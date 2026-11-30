import { SITES } from './process.js';
import { drawPlasmaView } from './plasma-view.js';

export class SurfaceView {
  constructor(canvas, onSelect) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.points = [];
    this.mode = 'surface';
    canvas.addEventListener('click', event => {
      const rect = canvas.getBoundingClientRect();
      const point = this.points.map(p => ({ ...p, distance: Math.hypot(p.x - (event.clientX - rect.left), p.y - (event.clientY - rect.top)) })).sort((a, b) => a.distance - b.distance)[0];
      if (point && point.distance < 35) onSelect(point.id);
    });
  }
  draw(clock, selected) {
    const c = this.canvas;
    const w = c.clientWidth;
    const h = c.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio); }
    const ctx = this.ctx;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (this.mode === 'plasma') { this.points = []; drawPlasmaView(ctx, w, h, clock, selected); return; }
    const project = (x, z) => ({ x: w / 2 + (x - z * 0.65) * w * 0.22, y: h * 0.59 + (x * 0.32 + z * 0.55) * h * 0.25 });
    ctx.beginPath();
    [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]].map(p => project(...p)).forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fillStyle = '#203746'; ctx.fill(); ctx.strokeStyle = '#3d5e6c'; ctx.stroke();
    const sphere = (x, y, radius, color) => {
      const gradient = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.08, x, y, radius);
      gradient.addColorStop(0, color); gradient.addColorStop(1, '#1a2b36');
      ctx.fillStyle = gradient; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    };
    this.points = SITES.map(site => ({ id: site.id, ...project(site.x, site.z) }));
    const material = clock.recipe.material, oxide = material === 'SiO2', nitride = material === 'Si3N4';
    // These 16 locations are reaction samples, not a crystalline or amorphous CIF.
    if (oxide || nitride || material === 'Si') {
      for (let i = 0; i < this.points.length; i++) {
        const p = this.points[i];
        const neighbours = this.points.filter((q, j) => j > i).toSorted((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 2);
        for (const q of neighbours) {
          if (clock.siteState(p.id).removed || clock.siteState(q.id).removed) continue;
          ctx.strokeStyle = oxide ? '#a27d79' : nitride ? '#7c8dbe' : '#586d7b'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          if (oxide || nitride) sphere((p.x + q.x) / 2, (p.y + q.y) / 2, 2.7, oxide ? '#e9a29e' : '#9aa6ed');
        }
      }
    }
    if (material === 'PolySi') {
      ctx.strokeStyle = '#b6aa78'; ctx.setLineDash([3, 3]);
      for (const x of [w * 0.35, w * 0.64]) { ctx.beginPath(); ctx.moveTo(x, h * 0.4); ctx.lineTo(x + 15, h * 0.81); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    const sorted = this.points.toSorted((a, b) => a.y - b.y);
    for (const p of sorted) {
      const state = clock.siteState(p.id);
      if (state.removed || state.sputtered) {
        ctx.strokeStyle = state.sputtered ? '#e18e81' : '#a27a54'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(p.x, p.y, state.sputtered ? 7 : 5, state.sputtered ? 4 : 2.5, 0, 0, Math.PI * 2); ctx.stroke();
      } else {
        sphere(p.x, p.y, 5.4, state.activated ? '#f0bc82' : '#9daeb9');
        if (state.adsorbed) {
          if (oxide) {
            const film = 3 + Math.min(4, clock.film) * 3;
            ctx.fillStyle = '#c8b59088'; ctx.fillRect(p.x - 6, p.y - 7 - film, 12, film);
            sphere(p.x, p.y - 7 - film, 2.7, '#d8c49f');
            sphere(p.x + 4, p.y - 10 - film, 2, '#8be1bc');
            sphere(p.x - 4, p.y - 10 - film, 2, '#8be1bc');
          } else {
          ctx.strokeStyle = state.activated ? '#dab98d' : '#7ebf9e';
          ctx.beginPath(); ctx.moveTo(p.x, p.y - 3); ctx.lineTo(p.x, p.y - 11); ctx.stroke();
          sphere(p.x, p.y - 12, 4.1, '#a1e7ba');
          }
        } else if (state.arrived) {
          const landing = state.events.find(e => e.type === 'adsorption');
          const arrival = state.events.find(e => e.type === 'arrival');
          const progress = Math.min(1, (clock.time - arrival.at) / (landing.at - arrival.at));
          if (clock.plasmaOn) sphere(p.x, p.y - 12 - 24 * (1 - progress), 3.1, '#a1e7ba');
        }
      }
      if (p.id === selected) {
        ctx.strokeStyle = '#b4e0d0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 10, 5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#c4e8dc'; ctx.font = '8px ui-monospace, monospace'; ctx.fillText(p.id, p.x + 10, p.y - 2);
      }
    }
    // Local tetrahedral motif: coordination concept, never the positions of the 16 sites.
    const mx = w - 32, my = 26;
    for (const [dx, dy] of [[-15, -7], [15, -7], [-11, 12], [11, 12]]) {
      ctx.strokeStyle = '#718894'; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + dx, my + dy); ctx.stroke();
      if (oxide || nitride) sphere(mx + dx * 0.53, my + dy * 0.53, 2.2, oxide ? '#e9a29e' : '#9aa6ed');
      sphere(mx + dx, my + dy, 2.6, '#9daeb9');
    }
    sphere(mx, my, 3.5, '#b5c9d4');
    ctx.fillStyle = '#a6becb'; ctx.font = '9px system-ui'; ctx.fillText(material + ' · 결합 개념', 9, 17);
    ctx.fillStyle = '#91acba'; ctx.font = '9px system-ui'; ctx.fillText('대표 site · 실측 원자 좌표 아님', 9, h - 10);
  }
}
