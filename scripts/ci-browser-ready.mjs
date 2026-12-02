/** Fail fast on a mismatched pinned browser image; never download at runtime. */
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {chromium,webkit} from 'playwright';
const require=createRequire(import.meta.url);
assert.equal(require('playwright/package.json').version,'1.56.1','Playwright package/image mismatch');
assert.equal(process.env.PLAYWRIGHT_BROWSERS_PATH,'/ms-playwright');
for(const [name,engine] of Object.entries({chromium,webkit})){
 const executable=engine.executablePath();
 assert.ok(executable.startsWith('/ms-playwright/'),name+' unexpected executable '+executable);
 assert.ok(existsSync(executable),name+' missing pinned executable '+executable);
 console.log('CI_BROWSER_READY',name,executable);
}
