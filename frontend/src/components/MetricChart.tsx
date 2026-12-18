type DataPoint = {
  label: string
  value: number
}

type MetricChartProps = {
  title: string
  unit?: string
  data: DataPoint[]
  strokeColor?: string
  maxVal?: number
}

export function MetricChart({
  title,
  unit = '%',
  data,
  strokeColor = '#67e8f9',
  maxVal = 100,
}: MetricChartProps) {
  const width = 460
  const height = 130
  const padX = 12
  const padY = 14
  const innerW = width - padX * 2
  const innerH = height - padY * 2

  const latest = data.length > 0 ? data[data.length - 1].value : null
  const computedMax = Math.max(maxVal, ...data.map((d) => d.value), 1)

  const points = data.map((d, idx) => {
    const x = data.length === 1 ? padX + innerW / 2 : padX + (idx / (data.length - 1)) * innerW
    const y = padY + innerH - (Math.min(d.value, computedMax) / computedMax) * innerH
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })

  const areaPoints =
    data.length > 1
      ? `${padX},${padY + innerH} ${points.join(' ')} ${padX + innerW},${padY + innerH}`
      : ''

  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-400">{title}</p>
        <p className="font-mono text-sm font-semibold text-white">
          {latest !== null ? `${latest.toFixed(1)}${unit}` : 'No data'}
        </p>
      </div>

      {data.length === 0 ? (
        <div className="mt-4 grid h-[110px] place-items-center rounded-lg border border-dashed border-white/[0.07] text-xs text-slate-500">
          Waiting for telemetry samples
        </div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 h-[120px] w-full overflow-visible">
          <line
            x1={padX}
            y1={padY}
            x2={padX + innerW}
            y2={padY}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="3 3"
          />
          <line
            x1={padX}
            y1={padY + innerH / 2}
            x2={padX + innerW}
            y2={padY + innerH / 2}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="3 3"
          />
          <line
            x1={padX}
            y1={padY + innerH}
            x2={padX + innerW}
            y2={padY + innerH}
            stroke="rgba(255,255,255,0.08)"
          />
          {areaPoints && <polygon points={areaPoints} fill={strokeColor} fillOpacity="0.09" />}
          {data.length > 1 ? (
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={points.join(' ')}
            />
          ) : (
            <circle
              cx={padX + innerW / 2}
              cy={padY + innerH - (data[0].value / computedMax) * innerH}
              r="4"
              fill={strokeColor}
            />
          )}
        </svg>
      )}
    </div>
  )
}
