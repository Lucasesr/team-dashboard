'use client';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useLang } from '../lib/lang';

// Gráfico de linha em SVG feito à mão. Um eixo só; cores pelas variáveis da paleta.
// Leitura: passar o cursor, tocar ou usar as setas com o foco no gráfico mostra o valor em texto.
// Por isso o valor também fica num <p aria-live>, e não só no <title> do ponto.
export function LineChart({
  values, labels, summary, format, zeroBased = false, height = 180, metric,
}: {
  values: number[]; labels: string[]; summary: string; format: (n: number) => string; zeroBased?: boolean; height?: number; metric: string;
}) {
  const { t } = useLang();
  const id = useId();
  const [active, setActive] = useState<number>(values.length - 1);
  // Largura real do gráfico: o SVG usa px de verdade, então os rótulos não encolhem no celular.
  // Começa em 640 (igual no servidor) e só muda depois do mount: sem divergência de hidratação.
  const [W, setW] = useState(640);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setW(Math.max(260, Math.min(760, Math.round(entry.contentRect.width))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (values.length === 0) return null;
  const H = height, padL = W < 400 ? 34 : 44, padR = W < 400 ? 40 : 56, padT = 16, padB = 30;
  const max0 = Math.max(...values), min0 = Math.min(...values);
  const span = max0 - min0 || Math.max(max0, 1) * 0.2;
  const lo = zeroBased ? 0 : min0 - span * 0.15;
  const hi = max0 + span * 0.15;
  const x = (i: number) => padL + (values.length === 1 ? (W - padL - padR) / 2 : (i * (W - padL - padR)) / (values.length - 1));
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ticks = [lo, (lo + hi) / 2, hi];
  const last = values.length - 1;
  // Rótulos contados a partir do último: a data mais recente sempre aparece e nunca colide com a anterior.
  // No celular cabem menos rótulos: a largura real decide quantos aparecem.
  const step = Math.ceil(labels.length / (W < 480 ? 3 : 6));
  const sel = Math.min(Math.max(active, 0), last);

  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((vx - padL) / (W - padL - padR)) * last);
    setActive(Math.min(Math.max(i, 0), last));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); setActive((a) => Math.max(0, Math.min(a, last) - 1)); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setActive((a) => Math.min(last, Math.min(a, last) + 1)); }
    if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    if (e.key === 'End') { e.preventDefault(); setActive(last); }
  };

  return (
    <figure className="chart" ref={box}>
      <div className="readout" id={`${id}-r`} aria-live="polite">
        <span className="readout-week">{labels[sel] ?? ''}</span>
        <span className="readout-value">{format(values[sel] ?? 0)}</span>
        <span className="readout-metric">{metric}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="group"
        aria-label={summary}
        aria-describedby={`${id}-r ${id}-h`}
        tabIndex={0}
        className="chart-svg"
        onPointerMove={onPointer}
        onPointerLeave={() => setActive(last)}
        onKeyDown={onKey}
        onFocus={() => setActive(last)}
      >
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={padL} x2={W - padR} y1={y(tk)} y2={y(tk)} className="grid" />
            <text x={padL - 8} y={y(tk) + 4} className="axis" textAnchor="end">{format(tk)}</text>
          </g>
        ))}
        {labels.map((l, i) => ((last - i) % step === 0) && (
          <text key={`${l}-${i}`} x={x(i)} y={H - 8} className="axis" textAnchor="middle">{l}</text>
        ))}
        <path d={path} className="series" fill="none" />
        {values.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === sel ? 5.5 : 3} className={i === sel ? 'dot dot-sel' : 'dot'} />
        ))}
        <line x1={x(sel)} x2={x(sel)} y1={padT} y2={H - padB} className="cursor" />
        <text x={x(last) + 10} y={y(values[last] ?? 0) + 4} className="value-label">{format(values[last] ?? 0)}</text>
      </svg>
      <p id={`${id}-h`} className="chart-hint">{t.chartHint}</p>
    </figure>
  );
}
