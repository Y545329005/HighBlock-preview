import { useRef, useState } from 'react';
import { useLang } from '../i18n';

// 手写签名板（2026-12-05 · 项目线上认购）
//
// 为什么用固定画布尺寸而不是跟随容器：签约弹层有进场动画，挂载瞬间
// clientWidth 常常是 0，按容器算会把画布初始化成 0 宽；固定 600×180
// 内部尺寸 + CSS 100% 缩放，任何容器宽度都能画，也便于导出 dataURL。
// 触屏要 pointer events + touch-action:none，否则手指一划页面先滚动。
const W = 600;
const H = 180;

export default function SignaturePad({ onChange }) {
  const { t } = useLang();
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  const ctxOf = () => {
    const c = canvasRef.current;
    if (!c) return null;
    const ctx = c.getContext('2d');
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#122D5E';
    return ctx;
  };

  const toCanvas = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    };
  };

  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawing.current = true;
    const ctx = ctxOf();
    const p = toCanvas(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };

  const onMove = (e) => {
    if (!drawing.current) return;
    e.preventDefault();
    const ctx = ctxOf();
    const p = toCanvas(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (empty) setEmpty(false);
  };

  const onUp = () => {
    if (!drawing.current) return;
    drawing.current = false;
    onChange?.(canvasRef.current.toDataURL('image/png'));
  };

  const clear = () => {
    const c = canvasRef.current;
    c.getContext('2d').clearRect(0, 0, W, H);
    setEmpty(true);
    onChange?.(null);
  };

  return (
    <div className="hb-sig">
      <canvas
        ref={canvasRef}
        className="hb-sig-canvas"
        width={W}
        height={H}
        role="img"
        aria-label={t('手写签名区')}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onUp}
      />
      {empty ? (
        <span className="hb-sig-hint" aria-hidden="true">{t('请在此处签名')}</span>
      ) : null}
      <div className="hb-sig-actions">
        <span className="hb-sig-note">{t('签名将作为本次认购的签署留痕')}</span>
        <button type="button" className="hb-sig-clear" onClick={clear}>{t('重签')}</button>
      </div>
    </div>
  );
}
