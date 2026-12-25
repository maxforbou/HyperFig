export function createSceneFunctions({
  newAppPage,
  caption,
  moveCursor,
  clickAt,
  clickSelector,
  typeSelector,
  loadScene,
  modelPoint,
  clickModel,
  clickObjectRow,
  recordRelative,
  waitRelative,
  performCue,
  titleCard,
  prepare,
  checkSelectors,
  dryRunAll,
}) {
  async function scene1(page, context) {
    let docs;
    await performCue(page, arguments[3], 0, async () => {
      await loadScene(page, 'tiling-237');
      await caption(page, 'maxforbou.github.io/HyperFig');
      await titleCard(page, 'HyperFig', 'Figures in the hyperbolic plane', 2500);
      return page.evaluate(() => ({
        ok: state.objects.some((o) => o.type === 'triangleTiling'),
        details: 'Exact {7,3} tiling behind the HyperFig title',
        readyRelative: 0,
      }));
    });
    await performCue(page, arguments[3], 1, async () => {
      await clickSelector(page, '#menuBtn-export');
      return {
        ok:
          (await page.locator('#tikzBtn').isVisible()) &&
          (await page.locator('#svgBtn').isVisible()),
        details: 'Export menu with TikZ and SVG choices',
      };
    });
    await performCue(page, arguments[3], 2, async () => {
      await page.keyboard.press('Escape');
      await clickSelector(page, '#menuBtn-help');
      [docs] = await Promise.all([context.waitForEvent('page'), clickSelector(page, '#docsBtn')]);
      await docs.close();
      await page.goto('file://' + path.join(root, 'docs.html'));
      docs = page;
      await docs.waitForFunction(() => document.body.innerText.includes('HyperFig'));
      await docs.evaluate(() => document.fonts.ready);
      await installOverlay(docs, 'One self-contained HTML file');
      return { ok: true, details: 'Offline documentation opened from the single-file app' };
    });
    await performCue(page, arguments[3], 3, async () => {
      await docs.evaluate(() => scrollTo({ top: 650, behavior: 'smooth' }));
      return {
        ok: await docs.evaluate(() => document.body.innerText.toLowerCase().includes('offline')),
        details: 'Documentation visible in the browser with no installation',
      };
    });
    await waitRelative(page, arguments[3].end - arguments[3].start);
  }

  async function scene2(page) {
    const timing = arguments[3];
    const A = [-0.36, -0.12],
      B = [0.34, -0.04],
      C = [-0.08, 0.39];
    await performCue(page, timing, 0, async () => {
      await loadScene(page, 'blank');
      await caption(page, 'Point (P) · Segment (J) · Measure');
      await clickSelector(page, '[data-tool="point"]');
      for (const z of [A, B, C]) await clickModel(page, z);
      return page.evaluate(() => ({
        ok: state.objects.filter((o) => o.type === 'point').length === 3,
        details: 'Three points placed with the Point tool',
      }));
    });
    await performCue(page, timing, 1, async () => {
      await clickSelector(page, '[data-tool="segment"]');
      for (const [a, b] of [
        [A, B],
        [B, C],
        [C, A],
      ]) {
        await clickModel(page, a);
        await clickModel(page, b);
      }
      return page.evaluate(() => ({
        ok: state.objects.filter((o) => o.type === 'segment').length === 3,
        details: 'Three geodesic segments joining the points',
      }));
    });
    await performCue(page, timing, 2, async () => {
      await loadScene(page, 'triangle');
      await page.evaluate(() => {
        appSettings.helperPoints = 'shown';
        syncUI();
        render();
      });
      await clickSelector(page, '#tab-measurements');
      return page.evaluate(() => ({
        ok: state.objects.filter((o) => o.type === 'measure').length === 4,
        details: 'Polygon with attached angle, length and area measurements',
      }));
    });
    await performCue(page, timing, 3, async () => {
      await clickObjectRow(page, 'o1');
      page.tutorialMeasureBefore = await page.evaluate(() =>
        state.objects.filter((o) => o.type === 'measure').map((o) => resolve(o.id).data?.value)
      );
      const from = await modelPoint(page, [-0.36, -0.12]);
      const to = await modelPoint(page, [-0.43, -0.015]);
      await moveCursor(page, from.x, from.y);
      await page.mouse.down();
      await moveCursor(page, to.x, to.y, 650);
      await page.mouse.up();
      await moveCursor(page, 1540, 820, 180);
      return page.evaluate(
        (before) => ({
          ok:
            JSON.stringify(
              state.objects
                .filter((o) => o.type === 'measure')
                .map((o) => resolve(o.id).data?.value)
            ) !== JSON.stringify(before),
          details: 'Vertex dragged while measurements remain linked',
        }),
        page.tutorialMeasureBefore
      );
    });
    await performCue(page, timing, 4, async () =>
      page.evaluate(
        (before) => ({
          ok:
            JSON.stringify(
              state.objects
                .filter((o) => o.type === 'measure')
                .map((o) => resolve(o.id).data?.value)
            ) !== JSON.stringify(before),
          details: 'Updated angles, length and area visible after the drag',
        }),
        page.tutorialMeasureBefore
      )
    );
    await performCue(page, timing, 5, async () => {
      const id = await page.evaluate(() => state.objects.find((o) => o.type === 'point').id);
      await clickObjectRow(page, id);
      return {
        ok:
          (await page
            .locator('#inspector label')
            .filter({ hasText: 'x (disk formula)' })
            .count()) === 1,
        details: 'Exact x (disk formula) field selected for a point',
      };
    });
    await performCue(page, timing, 6, async () => {
      const input = page
        .locator('#inspector label')
        .filter({ hasText: 'x (disk formula)' })
        .locator('input');
      await input.fill('acosh(2)/4');
      await input.press('Tab');
      await moveCursor(page, 1540, 820, 180);
      return page.evaluate(() => {
        const point = state.objects.find((o) => o.type === 'point');
        return {
          ok: point.x?.k === 'op',
          details: 'Exact expression acosh(2)/4 entered in the point inspector',
        };
      });
    });
  }

  async function scene3(page) {
    const timing = arguments[3];
    await loadScene(page, 'triangle');
    await caption(page, 'Disk · Half-plane · Band · Klein');
    for (const [index, selector, model, details] of [
      [0, '#modelDisk', 'disk', 'Poincaré disk'],
      [1, '#modelHalf', 'halfplane', 'Upper half-plane'],
      [2, '#modelBand', 'band', 'Band model'],
      [3, '#modelKlein', 'klein', 'Klein model'],
    ]) {
      await performCue(page, timing, index, async () => {
        await clickSelector(page, selector);
        return page.evaluate(
          (model) => ({ ok: state.view.model === model, details: `Same triangle in ${model}` }),
          model
        );
      });
    }
    await clickSelector(page, '#modelDisk');
  }

  async function scene4(page) {
    const timing = arguments[3];
    await performCue(page, timing, 0, async () => {
      await loadScene(page, 'constructions');
      await caption(page, 'Exact constructions');
      return page.evaluate(() => ({
        ok: ['bisector', 'circle', 'horocycle'].every((kind) =>
          state.objects.some((o) => o.type === kind || o.mode === kind)
        ),
        details: 'Bisector, circle and horocycle construction gallery',
      }));
    });
    await performCue(page, timing, 1, async () =>
      page.evaluate(() => ({
        ok: state.objects.some((o) => o.type === 'horocycle'),
        details: 'Hypercycle and horocycle remain visible in the construction gallery',
      }))
    );
    await performCue(page, timing, 2, async () => {
      await clickSelector(page, '[data-tool="circle"]');
      await clickSelector(page, '[data-tool="horocycle"]');
      await clickSelector(page, '[data-tool="select"]');
      return { ok: true, details: 'Circle and horocycle tool options shown in turn' };
    });
    await performCue(page, timing, 3, async () => {
      await clickObjectRow(page, 'o7');
      await clickSelector(page, '#tab-isometries');
      await clickSelector(page, '[data-tool="applyIsometry"]');
      await typeSelector(page, '#isoApplyCopies', '3');
      return page.evaluate(() => ({
        ok: selected.has('o7') && objectById('o7').type === 'polygon' && isoApplyId === 'o17',
        details: 'Polygon selected; 2π/7 rotation and three copies ready',
      }));
    });
    await performCue(
      page,
      timing,
      4,
      async () => {
        await clickSelector(page, '#isoApplyNow');
        await page.waitForFunction(
          () => state.objects.filter((o) => o.type === 'image').length === 3
        );
        await clickSelector(page, '#fitBtn');
        await page.keyboard.press('Escape');
        await moveCursor(page, 1540, 820, 250);
        return page.evaluate(() => ({
          ok:
            state.objects
              .filter((o) => o.type === 'image')
              .map((o) => o.power)
              .join(',') === '1,2,3' && selected.size === 0,
          details:
            'Three linked polygon copies at powers 1, 2 and 3, deselected and fitted on screen',
        }));
      },
      1.3
    );
    await performCue(
      page,
      timing,
      5,
      async () => {
        const before = await page.evaluate(() => toScreen(H.C()));
        const from = await modelPoint(page, [0.55, -0.45]);
        const to = await modelPoint(page, [0.68, -0.35]);
        await page.keyboard.down('Alt');
        await moveCursor(page, from.x, from.y);
        await page.mouse.down();
        await moveCursor(page, to.x, to.y, 650);
        await page.mouse.up();
        await page.keyboard.up('Alt');
        await moveCursor(page, 1540, 820, 200);
        const after = await page.evaluate(() => toScreen(H.C()));
        return {
          ok: Math.hypot(after.x - before.x, after.y - before.y) > 10,
          details: `Alt-drag moved the plane origin by ${Math.hypot(after.x - before.x, after.y - before.y).toFixed(1)} screen pixels`,
        };
      },
      1.2
    );
  }

  async function scene5(page, context) {
    const timing = arguments[3];
    let hyper;
    await performCue(page, timing, 0, async () => {
      await loadScene(page, 'gtri-III');
      await caption(page, 'Generalized triangles · three given quantities');
      await clickSelector(page, '[data-tool="generalizedTriangle"]');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'gtri');
        return {
          ok: o.variant === 'III' && o.given.slice(0, 3).every(Boolean),
          details: 'III panel with three angle inputs and three derived side values',
        };
      });
    });
    await performCue(page, timing, 1, async () => {
      await clickSelector(page, '#gtSolve');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'gtri');
        return {
          ok: o.variant === 'III' && o.solution.plainVertices.join(',') === '0.7,0.8,0.9',
          details: 'Ordinary III triangle solved from angles 0.7, 0.8 and 0.9',
        };
      });
    });
    await performCue(page, timing, 2, async () => {
      await loadScene(page, 'gtri-IIU');
      await clickSelector(page, '[data-tool="generalizedTriangle"]');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'gtri');
        return {
          ok: o.variant === 'IIU' && state.objects.filter((x) => x.type === 'polygon').length === 1,
          details: 'IIU quadrilateral with one ultraparallel vertex',
        };
      });
    });
    await performCue(page, timing, 3, async () =>
      page.evaluate(() => ({
        ok: state.objects.filter((o) => o.type === 'rightAngleMarker').length === 2,
        details: 'IIU quadrilateral with both right-angle markers visible',
      }))
    );
    await performCue(page, timing, 4, async () =>
      page.evaluate(() => ({
        ok:
          state.objects.filter((o) => o.type === 'measure').length === 6 &&
          state.objects.some((o) => o.type === 'geodesic'),
        details: 'IIU common perpendicular and its measurement visible',
      }))
    );
    await performCue(
      page,
      timing,
      5,
      async () => {
        await loadScene(page, 'gtri-UUU');
        await clickSelector(page, '[data-tool="generalizedTriangle"]');
        await clickSelector(page, '[data-gt-mode-vertex="0"]');
        await clickSelector(page, '[data-gt-mode-vertex="0"]');
        return page.evaluate(() => {
          const o = state.objects.find((o) => o.type === 'gtri');
          return {
            ok:
              o.variant === 'UUU' &&
              state.objects.filter((o) => o.type === 'rightAngleMarker').length === 6,
            details: 'UUU right-angled hexagon after toggling one input Angle then Distance',
          };
        });
      },
      1.2
    );
    await performCue(
      page,
      timing,
      6,
      async () => {
        await loadScene(page, 'gtri-dual-IIU');
        await clickObjectRow(page, 'o1');
        await clickSelector(page, '#gtEditCrossed');
        await clickSelector(page, '#gtApply');
        await page.waitForFunction(() => state.objects.find((o) => o.type === 'gtri').crossed);
        return page.evaluate(() => {
          const o = state.objects.find((o) => o.type === 'gtri');
          return {
            ok: o.crossed && document.querySelector('#gtEditCrossed').checked,
            details: 'Crossed ticked; the IIU figure redraws crossed with matching panel values',
          };
        });
      },
      1.4
    );
    await performCue(
      page,
      timing,
      7,
      async () => {
        await clickSelector(page, '#menuBtn-help');
        [hyper] = await Promise.all([
          context.waitForEvent('page'),
          clickSelector(page, '#hypertrigBtn'),
        ]);
        await hyper.close();
        await page.goto('file://' + path.join(root, 'hypertrig.html'));
        hyper = page;
        await hyper.waitForSelector('#patterns button');
        await hyper.evaluate(() => document.fonts.ready);
        await installOverlay(hyper, 'HyperTrig · III · identities');
        await clickSelector(hyper, '[data-pattern="III"]');
        for (const k of [0, 1, 2])
          await clickSelector(hyper, `[data-vertex-mode="${k}"][data-mode="I"]`);
        await typeSelector(hyper, '#q0', '0.7');
        page.tutorialHyperStarted = recordRelative(page);
        return {
          ok: (await hyper.locator('#q0').inputValue()) === '0.7',
          details: 'HyperTrig visible; III with the first angle 0.7 entered',
        };
      },
      1.2
    );
    await performCue(
      page,
      timing,
      8,
      async () => {
        await typeSelector(hyper, '#q1', '0.8');
        await typeSelector(hyper, '#q2', '0.9');
        await clickSelector(hyper, '#solveBtn');
        await hyper.waitForFunction(() => GTRIPage.state().solutions.length > 0);
        const quantities = await hyper.evaluate(() => GTRIPage.state().solutions[0].quantities);
        return {
          ok:
            Math.abs(quantities[3] - 1.3899246909) < 1e-8 &&
            Math.abs(quantities[5] - 1.5659932653) < 1e-8,
          details: `HyperTrig III values for the same angles 0.7, 0.8 and 0.9: ${JSON.stringify(quantities)}`,
        };
      },
      1.2
    );
    await performCue(page, timing, 9, async () => {
      if (!(await hyper.locator('#identityDetails').evaluate((element) => element.open)))
        await clickSelector(hyper, '#identityDetails summary');
      await hyper.waitForFunction(() => document.querySelector('#identityDetails').open);
      const text = await hyper.locator('#identityDetails').innerText();
      return {
        ok:
          (await hyper.locator('#identityDetails').evaluate((element) => element.open)) &&
          text.trim().length > 20,
        details: `HyperTrig identities open=${await hyper.locator('#identityDetails').evaluate((element) => element.open)}, text=${text.trim().slice(0, 120)}`,
      };
    });
    await waitRelative(page, Math.max(timing.end - timing.start, page.tutorialHyperStarted + 8.2));
    const hyperSeconds = recordRelative(page) - page.tutorialHyperStarted;
    if (hyperSeconds < 8)
      throw Error(`HyperTrig was visible for only ${hyperSeconds.toFixed(2)} s`);
    timing.hyperSeconds = hyperSeconds;
  }

  async function scene6(page) {
    const timing = arguments[3];
    await performCue(page, timing, 0, async () => {
      await loadScene(page, 'tiling-237');
      await caption(page, '(p,q,r) and {P,Q} tilings · normal style');
      await page.keyboard.press('Escape');
      return page.evaluate(() => ({
        ok: selected.size === 0,
        details: '(2,3,7) tiling deselected, with no green selection outline',
      }));
    });
    await performCue(page, timing, 1, async () => {
      await clickSelector(page, '[data-tool="tiling"]');
      await clickSelector(page, '#tilingTrianglesMode');
      return {
        ok:
          (await page.locator('#triExtent').inputValue()) === 'radius' &&
          (await page.locator('#triRadius').inputValue()) === '3.75',
        details: 'Hyperbolic-radius extent controls visible',
      };
    });
    await performCue(
      page,
      timing,
      2,
      async () => {
        await loadScene(page, 'blank');
        await clickSelector(page, '[data-tool="tiling"]');
        await clickSelector(page, '#tilingTrianglesMode');
        await typeSelector(page, '#triRadius', '2.5');
        await page.selectOption('#triDraw', 'polygons');
        await clickSelector(page, '#triPlaceCentre');
        await page.keyboard.press('Escape');
        return page.evaluate(() => ({
          ok:
            selected.size === 0 &&
            state.objects.some((o) => o.type === 'triangleTiling' && val(o.radius) === 2.5),
          details: 'Radius-2.5 triangle tiling drawn and deselected',
        }));
      },
      1.3
    );
    await performCue(
      page,
      timing,
      3,
      async () => {
        await loadScene(page, 'blank');
        await clickSelector(page, '[data-tool="tiling"]');
        await clickSelector(page, '#tilingTessellationMode');
        await typeSelector(page, '#tessP', '5');
        await typeSelector(page, '#tessQ', '4');
        await page.selectOption('#tessExtent', 'coronas');
        await typeSelector(page, '#tessLayers', '3');
        await clickSelector(page, '#tessPlaceCentre');
        await page.keyboard.press('Escape');
        return page.evaluate(() => ({
          ok:
            selected.size === 0 &&
            state.objects.some(
              (o) =>
                o.type === 'tessellation' &&
                val(o.p) === 5 &&
                val(o.q) === 4 &&
                o.extent === 'coronas'
            ),
          details: '{5,4} tiling using three coronas, deselected in its normal style',
        }));
      },
      1.4
    );
  }

  async function scene7(page) {
    const timing = arguments[3];
    await performCue(
      page,
      timing,
      0,
      async () => {
        await loadScene(page, 'bolza');
        await caption(page, 'Bolza surface · coloured side pairings');
        await clickObjectRow(page, 'o1');
        await clickSelector(page, '#tab-group');
        await page.selectOption('#domainPanelLabels', 'letters');
        await page.keyboard.press('Escape');
        return page.evaluate(() => {
          const o = state.objects.find((o) => o.type === 'fundamental');
          return {
            ok: o.sideLabels === 'letters' && selected.size === 0,
            details: 'Bolza octagon with coloured side pairings and no selection overlay',
          };
        });
      },
      1.2
    );
    await performCue(page, timing, 1, async () => ({
      ok: true,
      details: 'Bolza octagon and its coloured paired sides visible',
    }));
    await performCue(page, timing, 2, async () =>
      page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'fundamental');
        const labels = domainSideLabelData(o, resolve(o.id)).map((x) => x.text);
        return {
          ok: labels.includes('a') && labels.includes('a⁻¹') && !labels.includes('1'),
          details: 'Pair labels a/a⁻¹ through d/d⁻¹ replace the stray numeric 1 labels',
        };
      })
    );
    await performCue(
      page,
      timing,
      3,
      async () => {
        await clickObjectRow(page, 'o1');
        await clickSelector(page, '#tab-group');
        await clickSelector(page, '#showAllSystoles');
        await page.waitForFunction(
          () => state.objects.filter((o) => o.type === 'wrappedGeodesic').length === 12
        );
        await page.keyboard.press('Escape');
        await clickSelector(page, '#fitBtn');
        return page.evaluate(() => {
          const curves = state.objects.filter((o) => o.type === 'wrappedGeodesic');
          const visible = curves.every((o) => {
            const r = resolve(o.id);
            return r?.ok && r.pieces?.some((piece) => piece.points?.length >= 2);
          });
          return {
            ok: curves.length === 12 && visible && selected.size === 0,
            details: 'Twelve resolved systoles visibly drawn in accent style, deselected',
          };
        });
      },
      1.5
    );
    await performCue(page, timing, 4, async () => {
      await clickSelector(page, '[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'triangleSurface');
      return {
        ok: (await page.locator('#triangleSurface option').count()) > 0,
        details: 'Triangle-group quotient library shown without replacing the systole figure',
      };
    });
    await performCue(
      page,
      timing,
      5,
      async () => {
        for (const genus of ['2', '3', '4', '5', '6', '7'])
          await page.selectOption('#triangleGenus', genus);
        return {
          ok:
            (await page.locator('#triangleGenus option').allTextContents()).join(',') ===
            '2,3,4,5,6,7',
          details: 'Genus choices 2 through 7 from Conder’s tables shown in turn',
        };
      },
      1.2
    );
    await performCue(page, timing, 6, async () => ({
      ok: true,
      details: 'Conder table credit remains visible beside the genus 2–7 library controls',
    }));
    await performCue(
      page,
      timing,
      7,
      async () => {
        await loadScene(page, 'custom-octagon');
        await clickObjectRow(page, 'o10');
        await clickSelector(page, '#tab-group');
        await page.selectOption('#domainPanelLabels', 'letters');
        await clickObjectRow(page, 'o9');
        await clickSelector(page, '[data-tool="fundamental"]');
        await page.selectOption('#domainPreset', 'custom');
        await page.waitForFunction(
          () => document.querySelectorAll('[data-glue-arrow]').length === 2
        );
        await caption(page, 'Custom octagon · one pair glued');
        return page.evaluate(() => {
          const o = state.objects.find((o) => o.type === 'fundamental');
          return {
            ok:
              o.sidePairs.length === 1 &&
              document.querySelectorAll('[data-glue-arrow]').length === 2 &&
              document.querySelectorAll('[data-glue-unpaired="true"]').length === 6,
            details:
              'Custom octagon with one coloured glued pair, two arrows and six unpaired sides',
          };
        });
      },
      1.5
    );
  }

  async function scene8(page, _context, media) {
    const timing = arguments[3];
    await performCue(page, timing, 0, async () => {
      await loadScene(page, 'gtri-III');
      await caption(page, 'TikZ · SVG · JSON');
      await clickSelector(page, '#menuBtn-export');
      await clickSelector(page, '#tikzBtn');
      return {
        ok: await page.locator('#tikzExportDialog').isVisible(),
        details: 'Real TikZ export dialog with crop and margin options',
      };
    });
    await performCue(
      page,
      timing,
      1,
      async () => {
        await clickSelector(page, '#tikzCancel');
        await clickSelector(page, '#menuBtn-export');
        await moveCursor(page, 1540, 820, 300);
        await page.keyboard.press('Escape');
        await page.evaluate(
          ({ media }) => {
            const card = document.createElement('div');
            card.className = 'tutorial-compare';
            card.innerHTML = `<section><h2>TikZ → compiled PDF</h2><img src="file://${media.exportPng}"></section><section><h2>SVG export</h2><img src="file://${media.svgPng}"></section>`;
            document.body.appendChild(card);
          },
          { media }
        );
        await page.waitForFunction(() =>
          [...document.querySelectorAll('.tutorial-compare img')].every(
            (img) => img.complete && img.naturalWidth > 0
          )
        );
        return { ok: true, details: 'Compiled TikZ PDF beside the actual exported SVG rendering' };
      },
      1.2
    );
    await performCue(page, timing, 2, async () => {
      await page.evaluate(() => document.querySelector('.tutorial-compare')?.remove());
      await page.evaluate((png) => {
        const card = document.createElement('div');
        card.className = 'tutorial-compare';
        card.innerHTML = `<section><h2>Generalized-triangle cheat sheet · page 1</h2><img src="file://${png}"></section>`;
        document.body.appendChild(card);
      }, media.cheat1);
      await page.waitForFunction(() => document.querySelector('.tutorial-compare img')?.complete);
      return { ok: true, details: 'Cheat-sheet page one visible' };
    });
    await performCue(page, timing, 3, async () => {
      await page.evaluate(() => document.querySelector('.tutorial-compare')?.remove());
      await page.evaluate((png) => {
        const card = document.createElement('div');
        card.className = 'tutorial-compare';
        card.innerHTML = `<section><h2>Generalized-triangle cheat sheet · page 2</h2><img src="file://${png}"></section>`;
        document.body.appendChild(card);
      }, media.cheat2);
      await page.waitForFunction(() => document.querySelector('.tutorial-compare img')?.complete);
      return { ok: true, details: 'Cheat-sheet page two visible' };
    });
  }

  async function scene9(page) {
    const timing = arguments[3];
    await performCue(page, timing, 0, async () => {
      await loadScene(page, 'bolza-systoles');
      await caption(page, 'Free and open source');
      await page.evaluate(() => {
        state.view.scale = 180;
        selected = new Set();
        render();
      });
      return page.evaluate(() => ({
        ok:
          state.objects.filter((o) => o.type === 'wrappedGeodesic').length === 12 &&
          selected.size === 0,
        details: 'Bolza and its twelve systoles visible in normal style',
      }));
    });
    await performCue(page, timing, 1, async () => {
      await caption(page, 'github.com/maxforbou/HyperFig');
      await titleCard(
        page,
        'HyperFig',
        'App · HyperTrig · Documentation · github.com/maxforbou/HyperFig',
        2600
      );
      return { ok: true, details: 'Closing card with app, documentation and repository links' };
    });
  }

  const sceneFunctions = {
    1: scene1,
    2: scene2,
    3: scene3,
    4: scene4,
    5: scene5,
    6: scene6,
    7: scene7,
    8: scene8,
    9: scene9,
  };
  return sceneFunctions;
}
