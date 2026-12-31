// Offline checks for the published animated story.
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { storyLayout, progressForScroll, scrollForProgress, copyOffset, sceneForProgress, automaticFrame, AUTO_HOLDS_MS, AUTO_TRANSITION_MS, AUTO_DURATION_MS, photoFrame, PHOTO_DEMO_MS } from "./scroll-model.mjs";
const root = dirname(fileURLToPath(import.meta.url));
const html = await readFile(join(root,"index.html"),"utf8");
const js = await readFile(join(root,"story.js"),"utf8");
const css = await readFile(join(root,"story.css"),"utf8");
let assertions = 0;
const check = (condition, message) => { assert.ok(condition,message); assertions++; };
const book = html.match(/<section id="frog-story"[\s\S]*?<\/section>/)?.[0] || "";
check(html.includes('href="#frog-story">Our story</a>'), "The masthead links straight to the illustrated story");
check((book.match(/class="frog-book-page"/g)||[]).length===4,"All four original story chapters appear on the homepage");
for (const [i, name] of ["chaos","wand","learning","master"].entries()) {
  const stem = "story-0" + (i+1) + "-" + name;
  check(book.includes(stem+".jpg") && book.includes(stem+"-768.jpg"), "Original responsive artwork: "+name);
  check((await stat(join(root,"assets/responsive/"+stem+"-768.jpg"))).isFile(), "Mobile artwork exists: "+name);
}
check((html.match(/class="scene-copy"/g)||[]).length===6,"Six story chapters");
check((html.match(/data-copy="[0-5]"/g)||[]).length===6,"Unique chapter indexes");
for (const id of ["play","scrubber","rename","undo","motion","product","product-dialog","transcript","font-picker","store-link","store-state"]) check(html.includes(`id="${id}"`),`Control ${id}`);
for (const removed of ["class=\"eyebrow\"","class=\"feature-line\"","chapter-watermark","scene-caption","side-index","scroll-hint","id=\"begin\"","id=\"cast\"","id=\"replay\""]) check(!html.includes(removed),`Quiet story removes ${removed}`);
check((html.match(/class="scene-detail"/g)||[]).length===1,"Only one necessary supporting sentence across the six scenes");
check(html.includes('class="preview-notes"')&&html.includes("opt in"),"Privacy and AI consent facts remain in product notes");
check(html.includes('aria-live="polite"'),"Accessible story status");
check(html.includes('type="range"'),"Keyboard-operable scrubber");
check(!html.includes('noindex,nofollow'),"Homepage is indexable");
check(!/<form\b|type="file"|<iframe\b/i.test(html),"No account, payment or upload form");
check(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|showDirectoryPicker|showOpenFilePicker|localStorage|sessionStorage/.test(js),"No network, filesystem or persistent personal data API");
check(!/<(?:script|img|link)\b[^>]*(?:src|href)="https?:[^"]+"(?![^>]*canonical)/i.test(html.replace(/<link rel="canonical"[^>]+>/g,"")),"Assets stay on this site");
check(css.includes("prefers-reduced-motion"),"Reduced-motion support");
check(css.includes("max-width:760px"),"Mobile layout");
check(js.includes("document.hidden"),"Playback pauses in background");
check(html.includes('id="copy-flow"')&&css.includes(".story-copy-flow"),"Desktop copy has a native document-flow container outside the pinned scene");
check(!js.includes("distance * 40")&&!js.includes("ramp(Math.abs(distance)"),"No slow-motion text scrub or long heading crossfade");
check((html.match(/data-font-choice=/g)||[]).length===6,"Six switchable title fonts");
check(html.includes('<body data-font="heiti">') && html.includes('data-font-choice="heiti" aria-pressed="true"') && ['lanting','heiti'].every(key=>html.includes('data-font-choice="'+key+'"')&&css.includes('body[data-font='+key+']')),"Approved Heiti is the first-paint default and selected control");
check((html.match(/class="accent-word"/g)||[]).length===6,"Keyword color accents in every chapter");
check(!html.includes('class="coral">。</span>'),"No detached coral full stops");
check(html.includes("teton-reflection.webp") && html.includes("Cecil W. Stoughton"),"Real bundled landscape with photographer credit");
check(html.includes("Teton lake reflection.png"),"Both visible contents and new name describe the landscape");
check(js.includes('parameters.get("autoplay")!=="0"'),"Autoplay starts by default; explicit QA opt-out remains available");
check(js.includes("now-autoStartedAt"),"Autoplay uses elapsed wall time, never a capped per-frame counter");
check(js.includes('#transport,#font-picker'),"Touching pause and font controls is not mistaken for a native-scroll takeover");






check(html.includes('id="store-link" class="store-link" href="https://github.com/liwengtai-sudo/Froganize-Community"'),"Final download links straight to GitHub");
for (const match of html.matchAll(/(?:src|href)="(\.\/[^"#]+)"/g)) {
  const relative = match[1].slice(2).split("?")[0];
  check((await stat(join(root,relative))).isFile(),`Local asset ${relative}`);
}
if (process.argv.includes("--http")) {
  for (const path of ["","story.css","story.js","scroll-model.mjs","assets/froganize-3d-idle.png","assets/froganize-3d-organizing.png","assets/froganize-3d-calendar.png","assets/froganize-3d-success.png","assets/native-dashboard.png","assets/teton-reflection.webp"]) {
    const response=await fetch(`http://127.0.0.1:8472/${path}`,{method:"HEAD"});
    check(response.status===200,`Local HTTP 200: ${path||"/"}`);
  }
}
for (const [height,mobile] of [[735,false],[950,false],[844,true],[667,true]]) {
  const {step,end,height:total}=storyLayout(height,mobile);
  check(total>height+end,"Final scene has a reading hold");
  check(Math.abs(copyOffset(1,progressForScroll(500,step),step)-copyOffset(1,0,step)+500)<.001,"500px input moves copy exactly 500px");
  for (const chapter of [0,1,2,3,4,5]) {
    check(Math.abs(progressForScroll(scrollForProgress(chapter,step),step)-chapter)<.00001,"Scroll/position round trip");
    check(sceneForProgress(chapter)===chapter,"Every chapter has a complete visual endpoint");
  }
}
check(sceneForProgress(.1)===0,"Clear opening hold");
check(sceneForProgress(.7)===1,"Transition completes before next reading stop");
check(sceneForProgress(.9)===1,"No drifting visual during reading hold");
check(sceneForProgress(.4)>0&&sceneForProgress(.4)<1,"Transition still tracks real scroll");
check(sceneForProgress(.7,true)===1,"Reduced motion uses completed scenes");
let last=-1;
for(let i=0;i<=500;i++) { const current=sceneForProgress(i/100); check(current>=last,"Scene mapping stays monotonic");last=current; }
check(!/preventDefault\s*\([^)]*\)[^;]*wheel|scroll-snap-type/.test(js+css),"No wheel hijack or forced scroll snapping");
check(automaticFrame(0).phase==="hold","Automatic story opens on a complete, readable chapter");
check(automaticFrame(AUTO_HOLDS_MS[0]-1).progress===0,"Opening chapter pauses instead of continuously scrolling");
for(let chapter=0;chapter<5;chapter++) {
  for(const fraction of [.1,.25,.5,.75,.9]) {
    const frame=automaticFrame(AUTO_HOLDS_MS[chapter]+AUTO_TRANSITION_MS*fraction,chapter);
    check(frame.phase==="transition" && Math.abs(frame.progress-chapter-fraction)<1e-6,"All five automatic transitions use the full clock at an even pace");
  }
}
check(automaticFrame(AUTO_DURATION_MS).done&&automaticFrame(AUTO_DURATION_MS).progress===5,"Autoplay finishes on the final product page");
check(automaticFrame(AUTO_DURATION_MS+60000).progress===5,"Final page never loops away");
check(automaticFrame(0,3).progress===3,"Resume can start at the selected chapter");
check(automaticFrame(0,5).done,"Final frame is terminal");
const photoStart=AUTO_HOLDS_MS.slice(0,3).reduce((t,n)=>t+n+AUTO_TRANSITION_MS,0);
for (const [ms,expected] of [[0,"original"],[719,"original"],[1300,"scanning"],[2500,"renaming"],[PHOTO_DEMO_MS,"named"]]) {
  const hold=automaticFrame(photoStart+ms);
  check(hold.chapter===3 && hold.holdMs===ms && photoFrame(hold.holdMs).phase===expected,"Photo sequence runs during the stationary fourth chapter");
}
check(photoFrame(1400).light>0 && photoFrame(1400).rename===0,"Scan is visible while original filename stays readable");
check(photoFrame(0,true).phase==="named" && photoFrame(0,true).light===0,"Reduced motion skips directly to the result");
check(AUTO_HOLDS_MS[3]-PHOTO_DEMO_MS>=1500,"New filename remains readable before transition");
let autoLast=-1;
for(let ms=0;ms<=AUTO_DURATION_MS+1000;ms+=100) {const f=automaticFrame(ms);check(f.progress>=autoLast,"Automatic chapter progress is monotonic");autoLast=f.progress;}
console.log(JSON.stringify({passed:assertions,scope:"English animated story",externalResourcesInSource:false},null,2));
