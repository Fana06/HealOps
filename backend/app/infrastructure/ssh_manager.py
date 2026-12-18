import asyncio
from dataclasses import dataclass
import io
import logging
import socket
import time

import paramiko

from app.core.config import settings
from app.core.security import decrypt_secret


logger = logging.getLogger(__name__)


@dataclass
class SSHCommandResult:
    exit_code: int
    stdout: str
    stderr: str
    duration_ms: float


class SSHConnectionError(Exception):
    pass


def _load_private_key(key_text: str) -> paramiko.PKey:
    key_stream = io.StringIO(key_text.strip())
    for key_cls in (paramiko.Ed25519Key, paramiko.RSAKey, paramiko.ECDSAKey):
        try:
            key_stream.seek(0)
            return key_cls.from_private_key(key_stream)
        except paramiko.SSHException:
            continue
    raise SSHConnectionError("Unsupported or invalid SSH private key format")


class SSHManager:
    """Manages bounded, timeout-enforced SSH connections to Linux servers."""

    def __init__(self, max_concurrency: int | None = None) -> None:
        self._semaphore = asyncio.Semaphore(max_concurrency or settings.ssh_max_concurrency)

    def _connect_sync(
        self,
        *,
        host: str,
        port: int,
        username: str,
        auth_type: str,
        encrypted_credential: str,
        timeout: int,
    ) -> paramiko.SSHClient:
        credential = decrypt_secret(encrypted_credential) if encrypted_credential else ""
        if not credential:
            raise SSHConnectionError("No SSH credential configured for this server")

        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

        connect_kwargs: dict[str, object] = {
            "hostname": host,
            "port": port,
            "username": username,
            "timeout": timeout,
            "banner_timeout": timeout,
            "auth_timeout": timeout,
            "look_for_keys": False,
            "allow_agent": False,
        }

        if auth_type == "private_key":
            connect_kwargs["pkey"] = _load_private_key(credential)
        else:
            connect_kwargs["password"] = credential

        client.connect(**connect_kwargs)  # type: ignore[arg-type]
        return client

    def _exec_sync(
        self,
        *,
        host: str,
        port: int,
        username: str,
        auth_type: str,
        encrypted_credential: str,
        command: str,
        connect_timeout: int,
        command_timeout: int,
    ) -> SSHCommandResult:
        start = time.perf_counter()
        client: paramiko.SSHClient | None = None
        try:
            client = self._connect_sync(
                host=host,
                port=port,
                username=username,
                auth_type=auth_type,
                encrypted_credential=encrypted_credential,
                timeout=connect_timeout,
            )
            _, stdout_ch, stderr_ch = client.exec_command(command, timeout=command_timeout)
            stdout_data = stdout_ch.read().decode("utf-8", errors="replace")
            stderr_data = stderr_ch.read().decode("utf-8", errors="replace")
            exit_code = stdout_ch.channel.recv_exit_status()
            duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
            return SSHCommandResult(
                exit_code=exit_code,
                stdout=stdout_data,
                stderr=stderr_data,
                duration_ms=duration_ms,
            )
        except (paramiko.SSHException, socket.error, TimeoutError, OSError) as exc:
            raise SSHConnectionError(f"SSH error for {host}:{port}: {exc}") from exc
        finally:
            if client is not None:
                client.close()

    async def execute_command(
        self,
        *,
        host: str,
        port: int,
        username: str,
        auth_type: str,
        encrypted_credential: str,
        command: str,
        retries: int | None = None,
    ) -> SSHCommandResult:
        max_retries = settings.ssh_max_retries if retries is None else retries
        last_error: Exception | None = None

        async with self._semaphore:
            for attempt in range(max_retries + 1):
                try:
                    return await asyncio.to_thread(
                        self._exec_sync,
                        host=host,
                        port=port,
                        username=username,
                        auth_type=auth_type,
                        encrypted_credential=encrypted_credential,
                        command=command,
                        connect_timeout=settings.ssh_connect_timeout_seconds,
                        command_timeout=settings.ssh_command_timeout_seconds,
                    )
                except SSHConnectionError as exc:
                    last_error = exc
                    if attempt < max_retries:
                        await asyncio.sleep(0.5 * (2**attempt))

        assert last_error is not None
        raise last_error


ssh_manager = SSHManager()
