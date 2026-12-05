// 動作與音效使用同一組時長；所有 Animation 均登記到可取消時序。
function animate(element, frames, options, timeline) {
  if (!element?.animate) return;
  const animation = element.animate(frames, { fill: 'both', ...options });
  timeline.track(() => animation.cancel());
}

export function animateShake(root, duration, reduced, timeline) {
  const vessel = root.querySelector('.vessel-button');
  if (reduced) { animate(vessel, [{ opacity: 0.6 }, { opacity: 1 }], { duration }, timeline); return; }
  const frames = [{ transform: 'translateY(0) rotate(0)', offset: 0 }];
  for (let i = 0; i < 12; i++) frames.push({ transform: `translate(${i % 2 ? 5 : -5}px,-13px) rotate(${i % 2 ? 6 : -6}deg)`, offset: 0.08 + i * 0.045 });
  frames.push({ transform: 'translateY(-6px) rotate(0)', offset: 0.70 }, { transform: 'translateY(0) rotate(0)', offset: 1 });
  animate(vessel, frames, { duration, easing: 'ease-in-out' }, timeline);
  root.querySelectorAll('.bamboo-stick').forEach((stick, i) => animate(stick,
    [{ translate: '0 -4px' }, { translate: `${i % 2 ? 2 : -2}px 7px` }, { translate: '0 -4px' }],
    { duration: 170 + i % 3 * 15, iterations: 11, delay: i * 9, easing: 'ease-in-out' }, timeline));
  animate(root.querySelector('.selected-stick'), [
    { transform: 'translate(0,0) rotate(0)', offset: 0 },
    { transform: 'translate(0,-12px) rotate(-2deg)', offset: 0.48 },
    { transform: 'translate(0,-95px) rotate(-3deg)', offset: 0.65 },
    { transform: 'translate(0,-175px) rotate(0)', offset: 0.77 },
    { transform: 'translate(110px,-150px) rotate(16deg)', offset: 0.89 },
    { transform: 'translate(165px,15px) rotate(18deg)', offset: 1 },
  ], { duration, easing: 'ease-in-out' }, timeline);
}

export function animateThrow(root, faces, duration, reduced, timeline) {
  root.querySelectorAll('.jiaobei-piece').forEach((piece, i) => {
    const flight = piece.querySelector('.block-flight'), spinner = piece.querySelector('.block-spinner');
    if (reduced) { animate(flight, [{ opacity: 0.5 }, { opacity: 1 }], { duration }, timeline); return; }
    const left = i === 0, angle = left ? -15 : 15, direction = left ? 1 : -1;
    const landed = left ? 0.62 : 0.70;
    const ground = `translate(0,0) rotate(${angle + direction * 360}deg)`;
    animate(flight, [
      { transform: `translate(0,0) rotate(${angle}deg)`, offset: 0 },
      { transform: `translate(${left ? -12 : 10}%,-65%) rotate(${angle + direction * 70}deg) scale(.88)`, offset: left ? 0.30 : 0.35 },
      { transform: `translate(${left ? -8 : 8}%,-39%) rotate(${angle + direction * 210}deg) scale(.96)`, offset: left ? 0.48 : 0.55 },
      { transform: ground + ' scale(1.025,.98)', offset: landed },
      { transform: `translate(0,-10%) rotate(${angle + direction * 365}deg)`, offset: landed + 0.11 },
      { transform: ground + ' scale(1.02,.98)', offset: left ? 0.82 : 0.88 },
      { transform: `translate(0,-4%) rotate(${angle + direction * 358}deg)`, offset: left ? 0.88 : 0.94 },
      { transform: ground, offset: 1 },
    ], { duration, easing: 'linear' }, timeline);
    const flip = faces[i] === 0 ? 360 : 540;
    animate(spinner, [{ transform: 'rotateY(0)', offset: 0 }, { transform: `rotateY(${flip}deg)`, offset: landed }, { transform: `rotateY(${flip}deg)`, offset: 1 }], { duration, easing: 'ease-out' }, timeline);
    animate(piece.querySelector('.piece-shadow'), [{ opacity: 0.22, transform: 'scale(1)' }, { opacity: 0.08, transform: 'scale(.55)', offset: 0.35 }, { opacity: 0.25, transform: 'scale(1.08)', offset: landed }, { opacity: 0.2, transform: 'scale(1)' }], { duration }, timeline);
  });
}

export function animatePaper(root, duration, reduced, timeline) {
  animate(root.querySelector('.fortune-paper'), reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
    { opacity: 0, transform: 'translateY(55px) scale(.87,.08) rotate(-3deg)', offset: 0 },
    { opacity: 1, transform: 'translateY(15px) scale(.96,.16) rotate(-1deg)', offset: 0.25 },
    { opacity: 1, transform: 'translateY(0) scale(1,1) rotate(0)', offset: 1 },
  ], { duration, easing: 'cubic-bezier(.22,.7,.25,1)' }, timeline);
  animate(root.querySelector('.reading-content'), [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration }, timeline);
}

export function animateStamp(element, reduced, timeline) {
  if (reduced) return;
  animate(element, [{ opacity: 0, transform: 'scale(1.15)' }, { opacity: 1, transform: 'scale(.95) rotate(-3deg)', offset: 0.7 }, { opacity: 1, transform: 'scale(1) rotate(-3deg)' }], { duration: 360, easing: 'ease-out' }, timeline);
}
