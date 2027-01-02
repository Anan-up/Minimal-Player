// Run with node --test tests/player.cjs. Only these browser tests use Playwright.
const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const url = pathToFileURL(resolve(__dirname, '../index.html')).href;
let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL, args: ['--mute-audio'] });
});
after(async () => browser?.close());

async function openPlayer(t, width = 960){
  const page = await browser.newPage({ viewport: { width, height: 760 }, deviceScaleFactor: 1.25 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if(/^https?:/.test(r.url())) errors.push(r.url()); });
  page.setDefaultTimeout(5000);
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.addInitScript(() => {
    const read = File.prototype.arrayBuffer;
    window.reads = [];
    File.prototype.arrayBuffer = function(){
      window.reads.push(this.name);
      return read.call(this);
    };
  });
  await page.goto(url);
  return page;
}

// 8-bit PCM. Short clips use two channels and a pulse at the very end of the right channel.
function wav(seconds = 12){
  const rate = 8000;
  const channels = seconds > 1800 ? 1 : 2;
  const frames = rate * seconds + 150;
  const bytes = frames * channels;
  const buffer = Buffer.alloc(44 + bytes, 128);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + bytes, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * channels, 28);
  buffer.writeUInt16LE(channels, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(bytes, 40);
  for(let i = frames - 90; i < frames; i++) buffer[44 + (i+1)*channels - 1] = 150;
  return buffer;
}
const shortClip = wav();

async function load(page, name = 'clip.wav', buffer = shortClip){
  await page.setInputFiles('#file', { name, mimeType: 'audio/wav', buffer });
  await page.waitForFunction(() => document.querySelector('video').readyState >= 1);
}

test('dropping outside the stage is ignored and a local drop can be controlled in fullscreen', async t => {
  const page = await openPlayer(t);
  const transfer = await page.evaluateHandle(base64 => {
    const dt = new DataTransfer();
    const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    dt.items.add(new File([data], 'drop.wav'));
    return dt;
  }, shortClip.toString('base64'));
  await page.dispatchEvent('.foot', 'drop', {dataTransfer:transfer});
  assert(await page.isDisabled('#playBtn'));
  await page.dispatchEvent('#stage', 'drop', {dataTransfer:transfer});
  await page.waitForFunction(() => document.querySelector('video').readyState >= 1);
  assert.equal(await page.textContent('#wname'), 'drop.wav');
  await page.keyboard.press('f');
  await page.waitForSelector('#player.full');
  assert(await page.isVisible('#seek'));
  assert(await page.isVisible('#wave'));
  await page.click('#playBtn');
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0);
  await page.click('#fsBtn');
  await page.waitForSelector('#player.full', {state:'detached'});
});

test('fullscreen video fills the viewport with a slim, easy-to-seek overlay', async t => {
  const page = await openPlayer(t);
  // Use the WAV's real duration and seeking. Only simulate the presence of a video track.
  await page.locator('#video').evaluate(video => {
    Object.defineProperty(video, 'videoWidth', {value:640});
  });
  await load(page);
  await page.keyboard.press('f');
  await page.waitForSelector('#player.full');
  for(const [width, height, fraction] of [[1280,720,.75], [568,320,.25]]){
    await page.setViewportSize({width, height});
    assert.deepEqual(await page.locator('#video').boundingBox(), {x:0, y:0, width, height});
    assert(await page.isHidden('.meta'));
    assert(await page.isHidden('#wave'));
    const rail = await page.locator('.timeline').evaluate(el => getComputedStyle(el, '::before').height);
    assert.equal(rail, '3px');
    const seek = await page.locator('#seek').boundingBox();
    assert(seek.height >= 24 && seek.y + seek.height <= height);
    // Click above the visible rail to exercise the full hit area.
    await page.mouse.click(seek.x + seek.width*fraction, seek.y + 4);
    const progress = await page.locator('#video').evaluate(v => v.currentTime/v.duration);
    assert(Math.abs(progress - fraction) < .01);
  }
  await page.click('#playBtn');
  await page.mouse.move(100, 100);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.deck')).opacity === '0');
  assert(await page.locator('#video').evaluate(v => !v.paused));
  await page.mouse.move(150, 100);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.deck')).opacity === '1');
  await page.click('#fsBtn');
  await page.waitForSelector('#player.full', {state:'detached'});
  assert(await page.isVisible('.meta'));
  assert(await page.isVisible('#wave'));
});

test('empty state, invalid file, recovery and reselecting the same file', async t => {
  const page = await openPlayer(t, 320);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'chooseBtn');
  assert(await page.isDisabled('#playBtn'));
  await page.setInputFiles('#file', {name:'bad.mp3', mimeType:'audio/mpeg', buffer:Buffer.alloc(1024)});
  await page.waitForSelector('#surface.failed');
  assert.deepEqual(await page.evaluate(() => window.reads), []);
  assert(await page.isDisabled('#playBtn'));
  assert(await page.isHidden('#spectrum'));
  await load(page);
  await page.selectOption('#speed', '1.5');
  await page.click('#playBtn');
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0);
  await load(page);
  assert.deepEqual(await page.evaluate(() => {
    const v = document.querySelector('video');
    return [v.paused, v.currentTime, v.playbackRate, document.querySelector('#file').value];
  }), [true, 0, 1.5, '']);
});

test('drag previews without seeking, then commits once and accepts keyboard controls', async t => {
  const page = await openPlayer(t);
  await load(page);
  const {x,y,width,height} = await page.locator('#seek').boundingBox();
  const move = ratio => page.mouse.move(x + ratio * width, y + height/2);
  const time = () => page.evaluate(() => document.querySelector('video').currentTime);
  await page.evaluate(() => {
    window.seeks = 0;
    document.querySelector('video').addEventListener('seeking', () => window.seeks++);
  });
  await move(.2);
  await page.mouse.down();
  await move(.75);
  assert.equal(await time(), 0);
  assert(Math.abs(Number(await page.inputValue('#seek')) - 9) < .1);
  await page.mouse.up();
  await page.waitForFunction(() => window.seeks === 1);
  assert(Math.abs(await time() - 9) < .1);
  await page.keyboard.press('ArrowLeft');
  assert(Math.abs(await time() - 4) < .1);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !document.querySelector('video').paused);
  await page.keyboard.press('k');
  assert(await page.evaluate(() => document.querySelector('video').paused));
  await page.keyboard.press('m');
  assert(await page.isHidden('#vol'));
  await page.keyboard.press('m');
  assert(await page.isVisible('#vol'));
});

test('long files skip waveform decoding and keep the displayed progress across resize', async t => {
  const page = await openPlayer(t, 320);
  await load(page, 'long.wav', wav(1801));
  await page.click('#seek');
  await page.waitForFunction(() => document.querySelector('video').currentTime > 890);
  await page.setViewportSize({width:375, height:640});
  await page.waitForFunction(() => {
    const wave = document.querySelector('#wave');
    if(wave.width !== Math.round(wave.clientWidth * devicePixelRatio)) return false;
    const data = wave.getContext('2d').getImageData(0, Math.floor(wave.height/2), wave.width, 1).data;
    const dark = [];
    for(let i=0; i<data.length; i+=4) if(data[i+3]>128 && data[i]<100) dark.push(i/4);
    return dark.length && Math.abs(dark.at(-1) / wave.width - .5) < .06;
  });
  assert.deepEqual(await page.evaluate(() => window.reads), []);
});

test('a busy decoder skips intermediate files and preserves a narrow tail peak', async t => {
  const page = await openPlayer(t, 320);
  // Hold the first native decode until all four files have been selected.
  await page.evaluate(() => {
    const decode = BaseAudioContext.prototype.decodeAudioData;
    const barrier = new Promise(r => window.release = r);
    BaseAudioContext.prototype.decodeAudioData = async function(data){
      window.started = true;
      await barrier;
      return decode.call(this, data);
    };
  });
  await load(page, '1.wav', Buffer.from(shortClip).fill(128, 44));
  await page.waitForFunction(() => window.started);
  for(const name of ['2.wav','3.wav','4.wav']) await load(page, name);
  assert.deepEqual(await page.evaluate(() => window.reads), ['1.wav']);
  await page.evaluate(() => window.release());
  await page.waitForFunction(() => {
    const wave = document.querySelector('#wave');
    const data = wave.getContext('2d').getImageData(wave.width-5, Math.floor(wave.height*.15), 5, 1).data;
    return data.some((v,i) => i%4 === 3 && v>100);
  });
  assert.deepEqual(await page.evaluate(() => window.reads), ['1.wav','4.wav']);
});

test('mobile layout keeps the stage, enhanced volume panel and long file names in bounds', async t => {
  const page = await openPlayer(t, 320);
  const fits = () => page.evaluate(() =>
    ['.stage','.record','.controls','.boost-panel','.name'].every(selector => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return rect.left >= 0 && rect.right <= window.innerWidth;
    }));
  assert(await fits());
  await load(page, '长文件名'.repeat(35) + '.wav');
  await page.click('#boostToggle');
  assert(await fits());
  await page.focus('#boost');
  await page.keyboard.press('m');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'muteBtn');
  assert(await page.isHidden('#boostPanel'));
  await page.click('#muteBtn');
  assert(await page.isVisible('#boostPanel'));
  await page.click('#help');
  assert(await page.isVisible('#shortcuts'));
  await page.keyboard.press('k');
  assert(await page.evaluate(() => document.querySelector('video').paused));
  await page.keyboard.press('Escape');
  assert(await page.isHidden('#shortcuts'));
});
