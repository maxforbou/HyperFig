import { H, assert, close, launchPage, test } from '../lib/harness.mjs';

test('152.2 circle and horocycle arc lengths use the drawn sweep', async () => {
  const { browser, page } = await launchPage();
  try {
    const result = await page.evaluate(() => {
      const centre = newObject('point', { staticPoint: H.C(0.6, 0) }),
        circle = newObject('circle', { parents: [centre.id], radius: H.Num(1) }),
        at = (angle) =>
          newObject('point', {
            staticPoint: H.add(resolve(circle.id).circle.center, H.C(resolve(circle.id).circle.radius * Math.cos(angle), resolve(circle.id).circle.radius * Math.sin(angle))),
          }),
        arc = newObject('arc', { parents: [circle.id, at(0).id, at(Math.PI).id] }),
        smallArc = newObject('arc', { parents: [circle.id, at(0).id, at(0.5).id] }),
        measure = (o) => measureData(newObject('measure', { parents: [o.id], mode: 'length' })),
        integrateArc = (o) => {
          const r = resolve(o.id),
            centre = r.arcCircle.center,
            radius = r.arcCircle.radius,
            start = Math.atan2(r.from.y - centre.y, r.from.x - centre.x),
            sweep = Math.abs(r.arcRadius),
            steps = 20000,
            h = sweep / steps,
            integrand = (t) => {
              const x = centre.x + radius * Math.cos(start + t),
                y = centre.y + radius * Math.sin(start + t);
              return (2 * radius) / (1 - x * x - y * y);
            };
          let sum = integrand(0) + integrand(sweep);
          for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * integrand(i * h);
          return (sum * h) / 3;
        },
        xi = H.C(1, 0),
        horoData = H.horocycle(xi, H.C(0.2, 0.3)),
        horo = newObject('horocycle', {
          parents: [newObject('point', { staticPoint: xi }).id, newObject('point', { staticPoint: H.C(0.2, 0.3) }).id],
        }),
        horoAt = (angle) =>
          newObject('point', {
            staticPoint: H.add(horoData.center, H.C(horoData.radius * Math.cos(angle), horoData.radius * Math.sin(angle))),
          }),
        horoArc = newObject('arc', { parents: [horo.id, horoAt(-0.4).id, horoAt(0.4).id] }),
        horoResolved = resolve(horoArc.id),
        wa = H.uhp(H.mul(H.conj(xi), horoResolved.from)),
        wb = H.uhp(H.mul(H.conj(xi), horoResolved.to));
      return {
        pi: measure(arc).value,
        expectedPi: integrateArc(arc),
        small: measure(smallArc).value,
        expectedSmall: integrateArc(smallArc),
        horo: measure(horoArc).value,
        expectedHoro: Math.abs(wa.x - wb.x) / wa.y,
        span: horoResolved.arcRadius,
      };
    });
    close(result.pi, result.expectedPi, 1e-9, 'pi circle arc integral');
    close(result.pi, Math.PI * Math.sinh(1), 1e-12, 'antipodal points remain antipodal in the centred chart');
    close(result.small, result.expectedSmall, 1e-9, '0.5 circle arc integral');
    close(result.small, 0.9963429492435897, 1e-12, '0.5 circle arc');
    close(result.horo, result.expectedHoro, 1e-10, 'horocycle short arc');
    assert(result.span > 0 && result.span < Math.PI, 'horocycle uses the short Euclidean sweep');
  } finally {
    await browser.close();
  }
});
