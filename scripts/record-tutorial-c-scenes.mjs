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
  showAllInteriorAngles,
  checkTriangleAngles,
  chooseWorkingDomain,
  savePreparedScene,
  prepareTutorialScenes,
  clearHighlights,
  deselect,
  zoomCanvas,
  moveCursorSafe,
  clickFastSelector,
  startRecordClock,
}) {
  async function scene1(page, context) {
    let docs;
    await performCue(
      page,
      arguments[3],
      0,
      async () => {
        await loadScene(page, 'tiling-237');
        await caption(page, 'maxforbou.github.io/HyperFig');
        await deselect(page);
        return page.evaluate(() => ({
          ok: state.objects.some((o) => o.type === 'triangleTiling'),
          details: 'Exact {7,3} tiling visible in the full app at the opening',
        }));
      },
      0.6
    );
    await performCue(page, arguments[3], 1, async () => {
      await clickSelector(page, '#menuBtn-export');
      return {
        ok:
          (await page.locator('#tikzBtn').isVisible()) &&
          (await page.locator('#svgBtn').isVisible()),
        details: 'Export menu with TikZ and SVG choices',
      };
    });
    await performCue(
      page,
      arguments[3],
      2,
      async () => {
        await page.keyboard.press('Escape');
        await deselect(page);
        await clickSelector(page, '#menuBtn-help');
        [docs] = await Promise.all([context.waitForEvent('page'), clickSelector(page, '#docsBtn')]);
        await docs.close();
        await page.goto('file://' + path.join(root, 'docs.html'));
        docs = page;
        await docs.waitForFunction(() => document.body.innerText.includes('HyperFig'));
        await installOverlay(docs, 'One self-contained HTML file');
        return { ok: true, details: 'Offline documentation opened from the single-file app' };
      },
      1.8
    );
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
    await performCue(
      page,
      timing,
      0,
      async () => {
        await loadScene(page, 'blank');
        await caption(page, 'Point (P) · Segment (J) · Measure');
        await clickSelector(page, '[data-tool="point"]');
        for (const z of [A, B, C]) {
          await clickModel(page, z);
          await clearHighlights(page, false);
        }
        return page.evaluate(() => ({
          ok: state.objects.filter((o) => o.type === 'point').length === 3 && selected.size === 0,
          details: 'Three points placed with the Point tool and deselected',
        }));
      },
      1.2,
      true
    );
    await performCue(
      page,
      timing,
      1,
      async () => {
        await clickSelector(page, '[data-tool="segment"]');
        for (const [a, b] of [
          [A, B],
          [B, C],
          [C, A],
        ]) {
          await clickModel(page, a);
          await clickModel(page, b);
          await clearHighlights(page, false);
        }
        return page.evaluate(() => ({
          ok: state.objects.filter((o) => o.type === 'segment').length === 3 && selected.size === 0,
          details: 'Three geodesic segments joining the points, deselected',
        }));
      },
      2.0,
      true
    );
    await performCue(
      page,
      timing,
      2,
      async () => {
        await loadScene(page, 'triangle-measured');
        await page.evaluate(() => {
          appSettings.helperPoints = 'shown';
          syncUI();
          render();
        });
        return checkTriangleAngles(page);
      },
      0.3
    );
    await performCue(
      page,
      timing,
      3,
      async () => {
        page.tutorialMeasureBefore = await page.evaluate(() =>
          state.objects.filter((o) => o.type === 'measure').map((o) => resolve(o.id).data?.value)
        );
        const from = await modelPoint(page, [-0.36, -0.12]);
        const to = await modelPoint(page, [-0.43, -0.05]);
        await moveCursor(page, from.x, from.y);
        await page.mouse.down();
        await moveCursor(page, to.x, to.y, 150);
        await page.mouse.up();
        await deselect(page);
        await moveCursor(page, 1540, 820, 180);
        return page.evaluate(
          (before) => ({
            ok:
              JSON.stringify(
                state.objects
                  .filter((o) => o.type === 'measure')
                  .map((o) => resolve(o.id).data?.value)
              ) !== JSON.stringify(before) && selected.size === 0,
            details: 'Vertex dragged; all three interior angles, length and area update',
          }),
          page.tutorialMeasureBefore
        );
      },
      0.9,
      true
    );
    await performCue(page, timing, 4, async () => {
      await zoomCanvas(page, -180);
      return page.evaluate(
        (before) => ({
          ok:
            JSON.stringify(
              state.objects
                .filter((o) => o.type === 'measure')
                .map((o) => resolve(o.id).data?.value)
            ) !== JSON.stringify(before),
          details: 'Updated inward angle arcs, length and area visible after the drag',
        }),
        page.tutorialMeasureBefore
      );
    });
    await performCue(page, timing, 5, async () => {
      await clickSelector(page, '#fitBtn');
      return {
        ok: await page.evaluate(() => selected.size === 0),
        details: 'Whole measured triangle fitted before the exact-coordinate edit',
      };
    });
    await performCue(
      page,
      timing,
      6,
      async () => {
        await clickModel(page, [-0.43, -0.05]);
        const input = page
          .locator('#inspector label')
          .filter({ hasText: 'x (disk formula)' })
          .locator('input');
        await input.fill('-acosh(2)/4');
        await input.press('Tab');
        await deselect(page);
        await clickSelector(page, '#fitBtn');
        return page.evaluate(() => {
          const point = state.objects.find((o) => o.type === 'point');
          const polygon = resolve('o7');
          const outline = polygonGeodesicOutline(polygon.points, 'disk');
          const angles = state.objects
            .filter((o) => o.type === 'measure' && o.mode === 'angle')
            .map((o) => measureData(o));
          return {
            ok:
              point.x?.k === 'op' &&
              angles.length === 3 &&
              angles.every(
                (d) => d.value > 0.3 && d.arc[0].every((z) => pointInDrawnPolygon(z, outline))
              ) &&
              selected.size === 0,
            details: `A=(-acosh(2)/4,-0.05); well-shaped triangle angles ${angles.map((d) => d.value.toFixed(3)).join(', ')} rad, all arcs inward, no selection hold`,
          };
        });
      },
      0.9,
      true
    );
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
        await page.evaluate(() => fitView());
        await sleep(150);
        return page.evaluate(
          ({ model, details }) => {
            const points = state.objects
              .filter((o) => ['point', 'segment', 'polygon'].includes(o.type))
              .flatMap((o) => samplesFor(resolve(o.id)).flat())
              .map((z) => toScreen(z))
              .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
            const { w, h } = size();
            const visible =
              points.length >= 3 &&
              points.every((p) => p.x >= -2 && p.x <= w + 2 && p.y >= -2 && p.y <= h + 2);
            return {
              ok: state.view.model === model && visible && selected.size === 0,
              details: `${details}: same triangle fitted with all ${points.length} construction samples on canvas`,
            };
          },
          { model, details }
        );
      });
    }
    await clickSelector(page, '#modelDisk');
    await clickSelector(page, '#fitBtn');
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
    await performCue(page, timing, 1, async () => {
      await zoomCanvas(page, -140);
      return page.evaluate(() => ({
        ok: state.objects.some((o) => o.type === 'horocycle'),
        details: 'Closer view of the hypercycle and horocycle in the construction gallery',
      }));
    });
    await performCue(page, timing, 2, async () => {
      await clickFastSelector(page, '[data-tool="circle"]');
      await clickFastSelector(page, '[data-tool="horocycle"]');
      await clickFastSelector(page, '[data-tool="select"]');
      return { ok: true, details: 'Circle and horocycle tool options shown in turn' };
    });
    await performCue(page, timing, 3, async () => {
      await loadScene(page, 'constructions-copies');
      await clickSelector(page, '#tab-isometries');
      return page.evaluate(() => ({
        ok: state.objects.filter((o) => o.type === 'image').length === 3 && selected.size === 0,
        details: 'Three linked 2π/7 copies shown without a selection hold',
      }));
    });
    await performCue(
      page,
      timing,
      4,
      async () => {
        await clickSelector(page, '#fitBtn');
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
      1.5
    );
  }

  async function scene5(page, context) {
    const timing = arguments[3];
    let hyper;
    await performCue(
      page,
      timing,
      0,
      async () => {
        await loadScene(page, 'gtri-III');
        await caption(page, 'Generalized triangles · three given quantities');
        await clickSelector(page, '[data-tool="generalizedTriangle"]');
        return page.evaluate(() => {
          const o = state.objects.find((o) => o.type === 'gtri');
          return {
            ok: o.variant === 'III' && selected.size === 0 && o.given.slice(0, 3).every(Boolean),
            details: 'III panel with three angle inputs and three derived side values',
          };
        });
      },
      1.0
    );
    await performCue(page, timing, 1, async () => {
      await clickSelector(page, '#gtSolve');
      await deselect(page);
      await zoomCanvas(page, -120);
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'gtri');
        return {
          ok: o.variant === 'III' && o.solution.plainVertices.join(',') === '0.7,0.8,0.9',
          details: 'Ordinary III triangle solved from angles 0.7, 0.8 and 0.9',
        };
      });
    });
    await performCue(
      page,
      timing,
      2,
      async () => {
        await loadScene(page, 'gtri-IIU');
        await clickSelector(page, '[data-tool="generalizedTriangle"]');
        await deselect(page);
        return page.evaluate(() => {
          const o = state.objects.find((o) => o.type === 'gtri');
          return {
            ok:
              o.variant === 'IIU' && state.objects.filter((x) => x.type === 'polygon').length === 1,
            details: 'IIU quadrilateral with one ultraparallel vertex',
          };
        });
      },
      1.2
    );
    await performCue(page, timing, 3, async () => {
      await zoomCanvas(page, -160);
      return page.evaluate(() => ({
        ok: state.objects.filter((o) => o.type === 'rightAngleMarker').length === 2,
        details: 'Closer IIU view with both right-angle markers visible',
      }));
    });
    await performCue(page, timing, 4, async () => {
      await clickSelector(page, '#fitBtn');
      return page.evaluate(() => ({
        ok:
          state.objects.filter((o) => o.type === 'measure').length === 6 &&
          state.objects.some((o) => o.type === 'geodesic'),
        details: 'Fitted IIU common perpendicular and its measurement visible',
      }));
    });
    await performCue(
      page,
      timing,
      5,
      async () => {
        await loadScene(page, 'gtri-UUU');
        await clickSelector(page, '[data-tool="generalizedTriangle"]');
        await clickFastSelector(page, '[data-gt-mode-vertex="0"]');
        await clickFastSelector(page, '[data-gt-mode-vertex="0"]');
        await deselect(page);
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
      1.6
    );
    await performCue(
      page,
      timing,
      6,
      async () => {
        await loadScene(page, 'gtri-dual-IIU');
        await clickObjectRow(page, 'o1');
        await clickFastSelector(page, '#gtEditCrossed');
        await clickFastSelector(page, '#gtApply');
        await page.waitForFunction(() => state.objects.find((o) => o.type === 'gtri').crossed);
        await deselect(page);
        return page.evaluate(() => {
          const o = state.objects.find((o) => o.type === 'gtri');
          return {
            ok: o.crossed && selected.size === 0,
            details: 'Crossed IIU figure redrawn and immediately deselected',
          };
        });
      },
      1.9,
      true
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
        await installOverlay(hyper, 'HyperTrig · III · identities');
        await clickFastSelector(hyper, '[data-pattern="III"]');
        for (const k of [0, 1, 2])
          await clickFastSelector(hyper, `[data-vertex-mode="${k}"][data-mode="I"]`);
        await typeSelector(hyper, '#q0', '0.7');
        page.tutorialHyperStarted = recordRelative(page);
        return {
          ok: (await hyper.locator('#q0').inputValue()) === '0.7',
          details: 'HyperTrig visible; III with the first angle 0.7 entered',
        };
      },
      3.6
    );
    await performCue(
      page,
      timing,
      8,
      async () => {
        await typeSelector(hyper, '#q1', '0.8');
        await typeSelector(hyper, '#q2', '0.9');
        await clickFastSelector(hyper, '#solveBtn');
        await hyper.waitForFunction(() => GTRIPage.state().solutions.length > 0);
        const quantities = await hyper.evaluate(() => GTRIPage.state().solutions[0].quantities);
        return {
          ok:
            Math.abs(quantities[3] - 1.3899246909) < 1e-8 &&
            Math.abs(quantities[5] - 1.5659932653) < 1e-8,
          details: `HyperTrig III values for the same angles 0.7, 0.8 and 0.9: ${JSON.stringify(quantities)}`,
        };
      },
      2.5
    );
    await performCue(page, timing, 9, async () => {
      if (!(await hyper.locator('#identityDetails').evaluate((element) => element.open)))
        await clickFastSelector(hyper, '#identityDetails summary');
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
      await deselect(page);
      return page.evaluate(() => ({
        ok: selected.size === 0,
        details: '(2,3,7) tiling deselected, with no green selection outline',
      }));
    });
    await performCue(page, timing, 1, async () => {
      await clickFastSelector(page, '[data-tool="tiling"]');
      await clickFastSelector(page, '#tilingTrianglesMode');
      return {
        ok:
          (await page.locator('#triExtent').inputValue()) === 'radius' &&
          (await page.locator('#triRadius').inputValue()) === '3.75',
        details: 'Hyperbolic-radius extent controls visible',
      };
    });
    await performCue(page, timing, 2, async () => {
      await loadScene(page, 'tiling-radius-25');
      await clickSelector(page, '#fitBtn');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'triangleTiling');
        return {
          ok:
            selected.size === 0 &&
            o &&
            val(o.radius) === 2.5 &&
            resolve(o.id).tiling.polygons.length > 0,
          details: `Radius-2.5 triangle tiling placed with ${resolve(o.id).tiling.polygons.length} polygons, with no blank or preview interval`,
        };
      });
    });
    await performCue(page, timing, 3, async () => {
      await loadScene(page, 'tiling-54-coronas');
      await clickSelector(page, '#fitBtn');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'tessellation');
        const count = resolve(o.id).tessellation.polygons.length;
        return {
          ok:
            selected.size === 0 &&
            val(o.p) === 5 &&
            val(o.q) === 4 &&
            o.extent === 'coronas' &&
            val(o.layers) === 3 &&
            count > 1,
          details: `{5,4} tiling already placed with ${count} polygons in three coronas when its narration starts`,
        };
      });
    });
  }

  async function scene7(page) {
    const timing = arguments[3];
    await performCue(
      page,
      timing,
      0,
      async () => {
        await loadScene(page, 'bolza');
        await chooseWorkingDomain(page, 'o1');
        await page.selectOption('#domainPanelLabels', 'letters');
        await deselect(page);
        await clickSelector(page, '[data-tool="select"]');
        await clickSelector(page, '#fitBtn');
        await caption(page, 'Bolza surface · lettered side pairings');
        return page.evaluate(() => {
          const o = state.objects.find((o) => o.type === 'fundamental');
          return {
            ok: o.sideLabels === 'letters' && selected.size === 0,
            details: 'Bolza octagon with lettered side pairings and no selection overlay',
          };
        });
      },
      2.2
    );
    await performCue(page, timing, 1, async () => {
      await zoomCanvas(page, -160);
      return {
        ok: await page.evaluate(() => selected.size === 0),
        details: 'Closer view of the Bolza octagon and lettered paired sides',
      };
    });
    await performCue(page, timing, 2, async () => {
      await clickSelector(page, '#fitBtn');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'fundamental');
        const labels = domainSideLabelData(o, resolve(o.id)).map((x) => x.text);
        return {
          ok: labels.includes('a') && labels.includes('a⁻¹') && !labels.includes('1'),
          details: 'Fitted letter labels a/a⁻¹ through d/d⁻¹; no numeric pair-ID labels',
        };
      });
    });
    await performCue(
      page,
      timing,
      3,
      async () => {
        await chooseWorkingDomain(page, 'o1');
        await clickFastSelector(page, '#showAllSystoles');
        await page.waitForFunction(
          () => state.objects.filter((o) => o.type === 'wrappedGeodesic').length === 12
        );
        await deselect(page);
        await clickSelector(page, '[data-tool="select"]');
        await clickSelector(page, '#fitBtn');
        return page.evaluate(() => {
          const curves = state.objects.filter((o) => o.type === 'wrappedGeodesic');
          const visible = curves.every((o) => {
            const r = resolve(o.id);
            return r?.ok && r.pieces?.some((piece) => piece.points?.length >= 2);
          });
          const lengths = curves.map((o) => o.sourceLength);
          return {
            ok:
              curves.length === 12 &&
              visible &&
              lengths.every((x) => Math.abs(x - 3.057141838961995) < 1e-8) &&
              selected.size === 0,
            details: `Twelve visible systoles, every length ${lengths[0]?.toFixed(7)}, deselected`,
          };
        });
      },
      1.9,
      true
    );
    await performCue(page, timing, 4, async () => {
      await clickSelector(page, '[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'triangleSurface');
      return {
        ok: (await page.locator('#triangleSurface option').count()) > 0,
        details: 'Triangle-group quotient library shown over the finished systole figure',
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
      0.8
    );
    await performCue(
      page,
      timing,
      6,
      async () => {
        const count = await page.locator('#triangleSurface option').count();
        await deselect(page);
        await clickSelector(page, '[data-tool="select"]');
        await clickSelector(page, '#fitBtn');
        return {
          ok: count > 0 && (await page.evaluate(() => selected.size === 0)),
          details: 'Conder library closed again; clean Bolza systoles remain on screen',
        };
      },
      1.4
    );
    await performCue(
      page,
      timing,
      7,
      async () => {
        await loadScene(page, 'custom-octagon');
        await caption(page, 'Your own polygon · side pairings');
        const captionReady = recordRelative(page);
        await chooseWorkingDomain(page, 'o10');
        await page.selectOption('#domainPanelLabels', 'letters');
        await deselect(page);
        await clickSelector(page, '[data-tool="select"]');
        await clickSelector(page, '#fitBtn');
        return page.evaluate((captionReady) => {
          const o = state.objects.find((o) => o.type === 'fundamental');
          const labels = domainSideLabelData(o, resolve(o.id)).map((x) => x.text);
          return {
            ok:
              o.sidePairs.length === 1 &&
              labels.length === 2 &&
              labels.includes('a') &&
              labels.includes('a⁻¹') &&
              !labels.includes('1') &&
              selected.size === 0,
            details: `Custom octagon: one glued pair identified by ${labels.join(' / ')}, six unpaired sides, no selection or numeric 1 labels`,
            readyRelative: captionReady,
          };
        }, captionReady);
      },
      0.25
    );
  }

  async function scene8(page, _context, media) {
    const timing = arguments[3];
    await performCue(
      page,
      timing,
      0,
      async () => {
        await caption(page, 'TikZ · SVG · JSON');
        return {
          ok: await page.locator('#tikzExportDialog').isVisible(),
          details:
            'Scene cuts directly to the already-open TikZ export dialog, with no empty-disk interval',
        };
      },
      0.25
    );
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
            card.className = 'tutorial-compare exports';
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
        const sizes = await page.evaluate(() =>
          [...document.querySelectorAll('.tutorial-compare.exports img')].map((img) => {
            const box = img.getBoundingClientRect();
            return { width: box.width, height: box.height };
          })
        );
        const sameSize =
          sizes.length === 2 &&
          sizes.every((box) => box.width > 500 && box.height === 730) &&
          Math.abs(sizes[0].width - sizes[1].width) < 1;
        return {
          ok: sameSize,
          details: `Compiled TikZ PDF and standalone bounded SVG at the same displayed size: ${JSON.stringify(sizes)}`,
        };
      },
      2.2
    );
    await performCue(
      page,
      timing,
      2,
      async () => {
        await page.evaluate(() => document.querySelector('.tutorial-compare')?.remove());
        await page.evaluate((png) => {
          const card = document.createElement('div');
          card.className = 'tutorial-compare';
          card.innerHTML = `<section><h2>Generalized-triangle cheat sheet · page 1</h2><img src="file://${png}"></section>`;
          document.body.appendChild(card);
        }, media.cheat1);
        await page.waitForFunction(() => document.querySelector('.tutorial-compare img')?.complete);
        return { ok: true, details: 'Cheat-sheet page one visible' };
      },
      0.25
    );
    await performCue(
      page,
      timing,
      3,
      async () => {
        await page.evaluate(() => document.querySelector('.tutorial-compare')?.remove());
        await page.evaluate((png) => {
          const card = document.createElement('div');
          card.className = 'tutorial-compare';
          card.innerHTML = `<section><h2>Generalized-triangle cheat sheet · page 2</h2><img src="file://${png}"></section>`;
          document.body.appendChild(card);
        }, media.cheat2);
        await page.waitForFunction(() => document.querySelector('.tutorial-compare img')?.complete);
        return { ok: true, details: 'Cheat-sheet page two visible' };
      },
      0.25
    );
  }

  async function scene9(page) {
    const timing = arguments[3];
    await performCue(page, timing, 0, async () => {
      await loadScene(page, 'bolza-systoles');
      await caption(page, 'Free and open source · github.com/maxforbou/HyperFig');
      await clickSelector(page, '#fitBtn');
      return page.evaluate(() => {
        const curves = state.objects.filter((o) => o.type === 'wrappedGeodesic');
        return {
          ok:
            curves.length === 12 &&
            curves.every((o) => Math.abs(o.sourceLength - 3.057141838961995) < 1e-8) &&
            curves.every((o) => resolve(o.id).pieces?.some((piece) => piece.points?.length >= 2)) &&
            selected.size === 0,
          details:
            'Closing opens directly on the pre-generated Bolza systoles, with no selection or regeneration on camera',
        };
      });
    });
    await performCue(page, timing, 1, async () => {
      await caption(page, 'Free and open source · github.com/maxforbou/HyperFig');
      await moveCursor(page, 1540, 820, 300);
      return {
        ok: await page.evaluate(() => selected.size === 0),
        details: 'Repository link below a clean full-size frame of the finished Bolza figure',
      };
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
