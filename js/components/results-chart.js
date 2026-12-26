/**
 * FairTyper - High-Performance Canvas 2D Results Chart
 * Renders smooth WPM curve, Raw WPM dashed line, and error scatter points.
 * 100% Zero-dependency pure Canvas with HiDPI support and hover tooltips.
 */

export class ResultsChart {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.timeline = [];
    this.hoverIndex = -1;
    this.tooltipEl = null;

    this.initEvents();
  }

  setTooltipElement(el) {
    this.tooltipEl = el;
  }

  initEvents() {
    this.canvas.addEventListener("mousemove", (e) => this.handleMouseMove(e));
    this.canvas.addEventListener("mouseleave", () => this.handleMouseLeave());
  }

  /**
   * Render chart with timeline data
   * @param {Array<{ second: number, wpm: number, rawWpm: number, errors: number }>} timeline
   */
  render(timeline) {
    this.timeline = timeline || [];
    if (!this.canvas || !this.ctx) return;

    // Handle HiDPI displays
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    const width = rect.width || 700;
    const height = rect.height || 220;

    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.ctx.scale(dpr, dpr);

    this.draw(width, height);
  }

  draw(width, height) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, width, height);

    if (this.timeline.length < 2) {
      // Empty or 1-second state
      ctx.fillStyle = "#A6A078";
      ctx.font = "14px monospace";
      ctx.textAlign = "center";
      ctx.fillText("Complete a test to view WPM timeline", width / 2, height / 2);
      return;
    }

    const padding = { top: 25, right: 30, bottom: 35, left: 45 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    // Determine scale bounds
    const maxTime = Math.max(...this.timeline.map(t => t.second));
    const minTime = 1;
    const maxWpmVal = Math.max(...this.timeline.map(t => Math.max(t.wpm, t.rawWpm)), 20);
    const maxY = Math.ceil((maxWpmVal + 15) / 20) * 20;

    // Coordinate conversion helpers
    const getX = (sec) => padding.left + ((sec - minTime) / (maxTime - minTime || 1)) * chartW;
    const getY = (val) => padding.top + chartH - (val / maxY) * chartH;

    // 1. Grid Lines & Axis Labels
    ctx.strokeStyle = "rgba(166, 160, 120, 0.16)";
    ctx.lineWidth = 1;
    ctx.font = "11px monospace";
    ctx.fillStyle = "rgba(241, 235, 221, 0.65)";
    ctx.textAlign = "right";

    const ySteps = 4;
    for (let i = 0; i <= ySteps; i++) {
      const val = Math.round((maxY / ySteps) * i);
      const y = getY(val);
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();
      ctx.fillText(String(val), padding.left - 8, y + 4);
    }

    // X Axis Labels
    ctx.textAlign = "center";
    const xInterval = Math.max(1, Math.ceil(maxTime / 6));
    for (let s = 1; s <= maxTime; s += xInterval) {
      const x = getX(s);
      ctx.fillText(`${s}s`, x, height - 12);
    }

    // 2. WPM Gradient Area
    const grad = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
    grad.addColorStop(0, "rgba(214, 201, 154, 0.28)");
    grad.addColorStop(1, "rgba(214, 201, 154, 0.0)");

    ctx.beginPath();
    ctx.moveTo(getX(this.timeline[0].second), getY(this.timeline[0].wpm));
    for (let i = 1; i < this.timeline.length; i++) {
      const curr = this.timeline[i];
      ctx.lineTo(getX(curr.second), getY(curr.wpm));
    }
    ctx.lineTo(getX(this.timeline[this.timeline.length - 1].second), getY(0));
    ctx.lineTo(getX(this.timeline[0].second), getY(0));
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 3. Raw WPM Dashed Line
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(166, 160, 120, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(getX(this.timeline[0].second), getY(this.timeline[0].rawWpm));
    for (let i = 1; i < this.timeline.length; i++) {
      ctx.lineTo(getX(this.timeline[i].second), getY(this.timeline[i].rawWpm));
    }
    ctx.stroke();
    ctx.restore();

    // 4. Net WPM Solid Line
    ctx.strokeStyle = "#D6C99A";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(getX(this.timeline[0].second), getY(this.timeline[0].wpm));
    for (let i = 1; i < this.timeline.length; i++) {
      ctx.lineTo(getX(this.timeline[i].second), getY(this.timeline[i].wpm));
    }
    ctx.stroke();

    // 5. Error Markers (Ivory Cream centers ringed in Deep Forest for clear legibility on Warm Sand line)
    for (const t of this.timeline) {
      if (t.errors > 0) {
        const x = getX(t.second);
        const y = getY(t.wpm);
        ctx.fillStyle = "#F1EBDD";
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#17251F";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // 6. Active Hover Crosshair
    if (this.hoverIndex >= 0 && this.hoverIndex < this.timeline.length) {
      const hovered = this.timeline[this.hoverIndex];
      const hX = getX(hovered.second);
      const hY = getY(hovered.wpm);

      // Vertical line
      ctx.strokeStyle = "rgba(241, 235, 221, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hX, padding.top);
      ctx.lineTo(hX, height - padding.bottom);
      ctx.stroke();

      // Circle highlight
      ctx.fillStyle = "#D6C99A";
      ctx.beginPath();
      ctx.arc(hX, hY, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  handleMouseMove(e) {
    if (this.timeline.length < 2) return;
    const rect = this.canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const padding = { left: 45, right: 30 };
    const chartW = rect.width - padding.left - padding.right;

    const ratio = Math.max(0, Math.min(1, (mouseX - padding.left) / chartW));
    const targetIdx = Math.round(ratio * (this.timeline.length - 1));

    if (targetIdx !== this.hoverIndex) {
      this.hoverIndex = targetIdx;
      this.render(this.timeline);
      this.updateTooltip(e.clientX, e.clientY);
    }
  }

  handleMouseLeave() {
    this.hoverIndex = -1;
    this.render(this.timeline);
    if (this.tooltipEl) {
      this.tooltipEl.style.opacity = "0";
    }
  }

  updateTooltip(clientX, clientY) {
    if (!this.tooltipEl || this.hoverIndex < 0) return;
    const item = this.timeline[this.hoverIndex];
    if (!item) return;

    this.tooltipEl.innerHTML = `
      <div style="font-weight:600; margin-bottom:2px; color:#F1EBDD;">Second: ${item.second}s</div>
      <div style="color:#D6C99A;">WPM: ${item.wpm}</div>
      <div style="color:#A6A078;">Raw: ${item.rawWpm}</div>
      ${item.errors > 0 ? `<div style="color:#F1EBDD; text-decoration:underline wavy #D6C99A;">Errors: ${item.errors}</div>` : ""}
    `;

    this.tooltipEl.style.opacity = "1";
    this.tooltipEl.style.left = `${clientX + 14}px`;
    this.tooltipEl.style.top = `${clientY - 20}px`;
  }
}
