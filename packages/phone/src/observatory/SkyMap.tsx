import React, { useMemo, useState } from 'react'
import { coast } from './coast'
import { astroLines, bodies } from '@bytelight/shared/observatory'
import { useRoom } from './common'

const colors = ['#ffe67c', '#fd9bca', '#82ffe8', '#bca1ff']
export default function SkyMap({ birth }: { birth: number }) {
  const { a } = useRoom()
  const [i, pick] = useState(a.ruler)
  const paths = useMemo(() => {
    const samples = Array.from({ length: 179 }, (_, j) => astroLines(birth, 89 - j)[i])
    return colors.map((_, k) =>
      samples
        .map((row, j) => {
          const x = row[k],
            prev = samples[j - 1]?.[k]
          if (!Number.isFinite(x)) return ''
          return (Math.abs(prev - x) < 180 ? 'L' : 'M') + x.toFixed(2) + ',' + (j - 89)
        })
        .join(''),
    )
  }, [birth, i])
  return (
    <>
      <label>
        Show lines for
        <select value={i} onChange={(e) => pick(+e.target.value)}>
          {bodies.map((x, j) => (
            <option key={x} value={j}>
              {x}
            </option>
          ))}
        </select>
      </label>
      <div className="ob-map">
        <svg
          viewBox="-180 -90 360 180"
          style={{ width: '100%' }}
          aria-label={bodies[i] + ' angular lines and current location'}
        >
          <path d={coast} fillRule="evenodd" fill="#625795" />
          <path
            d={'M-180,' + -a.place.lat + 'h360'}
            stroke="white"
            opacity=".55"
            strokeDasharray="2 2"
            strokeWidth=".5"
          />
          {paths.map((d, j) => (
            <path key={j} d={d} fill="none" stroke={colors[j]} strokeWidth="1.3" />
          ))}
          <circle cx={a.place.lon} cy={-a.place.lat} r="2.6" fill="#fff" stroke="#231350" />
        </svg>
        <div className="ob-row">
          {['MC', 'IC', 'Asc', 'Dsc'].map((x, j) => (
            <span key={x} style={{ color: colors[j] }}>
              ━ {x}
            </span>
          ))}
        </div>
      </div>
      <small>
        White dot · {a.place.city}. Geocentric lines, without refraction. Land from Natural Earth.
      </small>
    </>
  )
}
