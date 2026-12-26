import fs from 'node:fs';
import path from 'node:path';

export function createTutorialOverlay({ out, recording, sleep }) {
  const frames = path.join(out, 'frames');
  fs.mkdirSync(frames, { recursive: true });

  async function install(page) {
    await page.addStyleTag({
      content: `
      #status,#toolInstruction{font-size:18px!important}
      #tutorial-cursor{position:fixed;z-index:1000000;width:24px;height:24px;pointer-events:none;filter:drop-shadow(0 1px 2px #0008)}
      #tutorial-cursor svg{display:block;width:24px;height:24px;overflow:visible}
      #tutorial-caption{position:fixed;z-index:999999;left:50%;bottom:56px;transform:translateX(-50%);max-width:86%;padding:10px 22px;border-radius:7px;background:#101820ed;color:#fff;font:600 25px/1.25 system-ui,sans-serif;text-align:center;pointer-events:none;box-shadow:0 2px 10px #0005}
      #tutorial-path{position:fixed;z-index:999999;left:92px;top:12px;max-width:65%;padding:8px 15px;border-radius:6px;background:#101820e8;color:#fff;font:600 20px/1.2 system-ui,sans-serif;pointer-events:none}
      #tutorial-keys{position:fixed;z-index:999999;right:20px;top:68px;max-width:440px;padding:10px 16px;border-radius:6px;background:#101820ed;color:#fff;font:600 23px/1.25 ui-monospace,monospace;white-space:pre-wrap;pointer-events:none}
      .tutorial-ripple{position:fixed;z-index:999998;width:24px;height:24px;border:4px solid #1674c4;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);animation:tutorialRipple .6s ease-out forwards}
      .tutorial-ripple.right{border-color:#df7b19}
      .tutorial-click-tag{position:fixed;z-index:999998;transform:translate(12px,12px);padding:2px 6px;border-radius:4px;background:#1674c4;color:#fff;font:700 15px system-ui;pointer-events:none}
      .tutorial-click-tag.right{background:#df7b19}
      .tutorial-target{position:fixed;z-index:999997;border:3px solid #e8a13a;border-radius:8px;box-shadow:0 0 0 3px #fff9;pointer-events:none;animation:tutorialTarget 1s ease-out forwards}
      .tutorial-card{position:fixed;z-index:999996;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f8fafbf5;color:#15283a;font:600 50px/1.2 system-ui,sans-serif;text-align:center;pointer-events:none}
      .tutorial-card small{font:400 27px/1.5 system-ui,sans-serif;margin-top:20px}
      #tutorial-magnifier{position:fixed;z-index:999995;right:22px;bottom:120px;min-width:210px;max-width:430px;padding:14px 20px;border:3px solid #e8a13a;border-radius:9px;background:#fff;color:#101820;box-shadow:0 5px 22px #0005;font:600 30px/1.25 system-ui;text-align:center;pointer-events:none}
      #tutorial-magnifier small{display:block;margin-bottom:6px;font:600 16px/1.2 system-ui;color:#425466}
      @keyframes tutorialRipple{to{width:76px;height:76px;opacity:0}}
      @keyframes tutorialTarget{0%,70%{opacity:1}100%{opacity:0}}
    `,
    });
    await page.evaluate(() => {
      const make = (id, parent = document.body) => {
        const element = document.createElement('div');
        element.id = id;
        element.hidden = true;
        parent.appendChild(element);
        return element;
      };
      const cursor = make('tutorial-cursor');
      cursor.hidden = false;
      cursor.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 1 L2 20 L7 15 L11 23 L15 21 L11 13 L19 13 Z" fill="white" stroke="white" stroke-width="4" stroke-linejoin="round"/><path d="M2 1 L2 20 L7 15 L11 23 L15 21 L11 13 L19 13 Z" fill="black" stroke="black" stroke-width="1" stroke-linejoin="round"/></svg>';
      make('tutorial-caption');
      make('tutorial-path');
      make('tutorial-keys');
      window.tutorialCursor = { x: innerWidth / 2, y: innerHeight / 2 };
    });
    const centre = await page.evaluate(() => innerWidth / 2);
    await move(page, centre, 450, 0);
  }

  async function move(page, x, y, duration = 600) {
    const from = await page.evaluate(() => window.tutorialCursor || { x: 800, y: 450 });
    const count = Math.max(1, Math.round(duration / 25));
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const px = from.x + (x - from.x) * t,
        py = from.y + (y - from.y) * t;
      await page.mouse.move(px, py);
      await page.evaluate(
        ({ x, y }) => {
          window.tutorialCursor = { x, y };
          const cursor = document.getElementById('tutorial-cursor');
          if (cursor) {
            cursor.style.left = x - 2 + 'px';
            cursor.style.top = y - 2 + 'px';
          }
        },
        { x: px, y: py }
      );
      if (duration) await sleep(25);
    }
    await sleep(recording ? 450 : 250);
  }

  async function clickEffect(page, x, y, button) {
    await page.evaluate(
      ({ x, y, button }) => {
        const ripple = document.createElement('div');
        ripple.className = 'tutorial-ripple' + (button === 'right' ? ' right' : '');
        ripple.style.left = x + 'px';
        ripple.style.top = y + 'px';
        document.body.appendChild(ripple);
        const tag = document.createElement('div');
        tag.className = 'tutorial-click-tag' + (button === 'right' ? ' right' : '');
        tag.style.left = x + 'px';
        tag.style.top = y + 'px';
        tag.textContent = button === 'right' ? 'R' : 'L';
        document.body.appendChild(tag);
        setTimeout(() => {
          ripple.remove();
          tag.remove();
        }, 650);
      },
      { x, y, button }
    );
  }

  async function target(page, selector, duration = 650) {
    const locator = page.locator(selector).first();
    await locator.waitFor({ state: 'visible', timeout: 15000 });
    const box = await locator.boundingBox();
    if (!box) throw Error(`Cannot ring ${selector}`);
    await page.evaluate((box) => {
      const ring = document.createElement('div');
      ring.className = 'tutorial-target';
      Object.assign(ring.style, {
        left: box.x - 5 + 'px',
        top: box.y - 5 + 'px',
        width: box.width + 10 + 'px',
        height: box.height + 10 + 'px',
      });
      document.body.appendChild(ring);
      setTimeout(() => ring.remove(), 1050);
    }, box);
    if (duration) await sleep(duration);
    return box;
  }

  async function text(page, selector, value) {
    await page.evaluate(
      ({ selector, value }) => {
        const element = document.getElementById(selector);
        if (element) {
          element.textContent = value;
          element.hidden = !value;
        }
      },
      { selector, value }
    );
  }

  async function caption(page, value, toolPath = '') {
    await text(page, 'tutorial-caption', value);
    await text(page, 'tutorial-path', toolPath);
  }

  async function keys(page, value, hold = 700) {
    await text(page, 'tutorial-keys', value);
    if (hold) await sleep(hold);
  }

  async function chapter(page, title, subtitle) {
    if (!recording) return;
    await page.evaluate(
      ({ title, subtitle }) => {
        const card = document.createElement('div');
        card.className = 'tutorial-card';
        const heading = document.createElement('div');
        heading.textContent = title;
        const small = document.createElement('small');
        small.textContent = subtitle;
        card.append(heading, small);
        document.body.appendChild(card);
        setTimeout(() => card.remove(), 1500);
      },
      { title, subtitle }
    );
    await sleep(1500);
  }

  async function capture(page, name) {
    const file = path.join(frames, name + '.jpg');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file, type: 'jpeg', quality: 78 });
    return file;
  }

  async function magnify(page, selector, label, hold = 1500) {
    const box = await target(page, selector, 0);
    const value = await page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const input = element.matches('input,select') ? element.value : '';
        return (
          input ||
          element.getAttribute('aria-label') ||
          element.getAttribute('title') ||
          element.textContent.trim() ||
          'Defining-point handle'
        );
      });
    await page.evaluate(
      ({ label, value }) => {
        let element = document.getElementById('tutorial-magnifier');
        if (!element) {
          element = document.createElement('div');
          element.id = 'tutorial-magnifier';
          document.body.appendChild(element);
        }
        element.replaceChildren();
        const small = document.createElement('small');
        small.textContent = label;
        const content = document.createElement('div');
        content.textContent = value;
        element.append(small, content);
      },
      { label, value }
    );
    await sleep(hold);
    await page.evaluate(() => document.getElementById('tutorial-magnifier')?.remove());
    return box;
  }

  async function mediaCard(page, file, title, hold = 3000) {
    if (!recording) return;
    await page.evaluate(
      async ({ file, title }) => {
        const card = document.createElement('div');
        card.className = 'tutorial-card';
        const heading = document.createElement('div');
        heading.textContent = title;
        heading.style.fontSize = '36px';
        heading.style.marginBottom = '18px';
        const image = document.createElement('img');
        image.src = 'file://' + file;
        image.style.maxWidth = '82%';
        image.style.maxHeight = '74vh';
        image.style.objectFit = 'contain';
        image.style.border = '1px solid #ccd4dc';
        card.append(heading, image);
        document.body.appendChild(card);
        await image.decode();
        setTimeout(() => card.remove(), 3000);
      },
      { file, title }
    );
    await sleep(hold);
  }

  return {
    install,
    move,
    clickEffect,
    target,
    caption,
    keys,
    chapter,
    capture,
    magnify,
    mediaCard,
    text,
  };
}
