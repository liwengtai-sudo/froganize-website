/* Local-only choreography. No network calls, file-system access, uploads or AI API. */
import { storyLayout, progressForScroll, scrollForProgress, copyOffset, sceneForProgress, automaticFrame, photoFrame, PHOTO_DEMO_MS } from "./scroll-model.mjs?v=flow-6";

(() => {
  "use strict";
  history.scrollRestoration = "manual";
  const readingSection = () => ["#transcript", "#frog-story"].includes(location.hash);
  if (!readingSection()) window.scrollTo(0,0);
  const $ = (id) => document.getElementById(id);
  const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
  const mix = (a, b, p) => a + (b - a) * p;
  const ease = (p) => { p = clamp(p); return p * p * (3 - 2 * p); };
  const ramp = (p, a, b) => ease((p - a) / (b - a));
  const range = (p, a, b, c, d) => ramp(p, a, b) * (1 - ramp(p, c, d));
  const titles = ["A crowded desktop", "The folder wand", "File by month", "Name a screenshot", "History and undo", "Inside the app"];
  const shortTitles = ["The pile", "The wand", "Tidy", "Rename", "Undo", "Your desktop"];
  const reduceQuery = matchMedia("(prefers-reduced-motion: reduce)");
  const parameters = new URLSearchParams(location.search);
  const fontNames = [...document.querySelectorAll("[data-font-choice]")].map(button=>button.dataset.fontChoice);
  let reduced = reduceQuery.matches;
  let progress = 0, playing = false, lastTime = 0, tween = null, scale = 1;
  let autoLayout = false, autoElapsed = 0, autoStartedAt = 0, autoStartChapter = 0, autoFrame = null;
  let lastProgrammaticY = null, autoStartPending = false, userIntervened = false;
  let activeChapter = -1, undoTarget = 0, undoValue = 0;
  let photoStart = null, photoElapsed = 0, photoChapter = -1, lastPhotoPaint = -1;
  let maxScroll = 1, scrollStep = 1, mobileLayout = false, lastRender = -1, frame = 0, pageVisible = true;
  const copies = [...document.querySelectorAll("[data-copy]")];
  const navButtons = [...document.querySelectorAll("#chapter-nav button")];
  const frog = $("frog"), shadow = $("frog-shadow"), world = $("world");
  const playButton = $("play"), playLabel = $("play-label"), playIcon = $("play-icon");
  const objects = [];
  // All copy remains readable and keyboard-reachable, like normal page content.
  // Only the shared scene is pinned; no long opacity crossfade covers the text.
  copies.forEach(el => { el.inert = false; el.removeAttribute("aria-hidden"); });

  // Six months and a November calendar: all content is explicitly illustrative.
  ["06", "07", "08", "09", "10", "11"].forEach((month) => {
    const cubby = document.createElement("div");
    cubby.className = "shelf-cubby";
    cubby.innerHTML = `<div class="shelf-folder"></div><span>2026 / ${month}</span>`;
    $("shelf-grid").append(cubby);
  });
  for (let i = 0; i < 6; i++) $("calendar-days").append(document.createElement("span"));
  for (let i = 1; i <= 30; i++) {
    const day = document.createElement("span");
    day.textContent = i;
    if ([6, 12, 17].includes(i)) day.classList.add("has-record");
    if (i === 17) day.classList.add("selected");
    $("calendar-days").append(day);
  }
  const fileSpecs = [
    [115, 155, -17, "DOC", "Project brief.docx", "doc"],
    [740, 102, 14, "", "Travel photo.png", "photo"],
    [70, 438, -14, "PDF", "Meeting notes.pdf", "doc"],
    [735, 480, 12, "XLS", "Monthly report.xlsx", "chart"],
    [265, 590, -12, "", "Work files", "folder"],
    [545, 15, 10, "DOC", "Ideas.docx", "doc"],
    [345, 85, -9, "", "Screenshot…png", "photo"],
    [850, 310, 18, "", "Design assets", "folder"],
    [105, 295, 9, "PDF", "Product guide.pdf", "doc"]
  ];
  fileSpecs.forEach(([x, y, r, type, name, kind], i) => {
    const el = document.createElement("div");
    el.className = "file-object";
    if (kind === "folder") el.innerHTML = `<div class="folder-shape"><span>${name}</span></div>`;
    else if (kind === "photo") el.innerHTML = `<div class="file-paper is-photo"><div class="mini-photo${i === 6 ? " shot-thumbnail" : ""}"></div><span class="file-name">${name}</span></div>`;
    else el.innerHTML = `<div class="file-paper"><span class="file-type">${type}</span>${kind === "chart" ? '<div class="mini-chart"><i></i><i></i><i></i><i></i></div>' : '<div class="paper-lines"><i></i><i></i><i></i><i></i></div>'}<span class="file-name">${name}</span></div>`;
    $("files").append(el);
    objects.push({el, x, y, r, slotX: 490 + (i % 3) * 93, slotY: 290 + Math.floor((i % 6) / 3) * 123, size: i === 4 || i === 7 ? .94 : .88});
  });
  const sparks = Array.from({length: 15}, (_, i) => {
    const el = document.createElement("i"); el.className = "spark";
    $("sparkles").append(el);
    return {el, angle: i * 2.39996, radius: 90 + i * 13};
  });

  function position(el, x, y, s = 1, rot = 0, opacity = 1) {
    el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${rot}deg) scale(${s})`;
    el.style.opacity = clamp(opacity);
  }
  function keyframes(t, values) {
    const i = Math.min(4, Math.floor(clamp(t, 0, 5)));
    const u = ease(t - i);
    return values[i].map((v, n) => mix(v, values[i + 1][n], u));
  }
  function fit() {
    mobileLayout = innerWidth <= 760;
    const layout = storyLayout($("stage").clientHeight,mobileLayout);
    scrollStep = layout.step;
    maxScroll = layout.end;
    $("story-scroll").style.height = `${layout.height}px`;
    $("stage").dataset.scrollStep = String(scrollStep);
    const copyParent = (mobileLayout || autoLayout) ? document.querySelector(".story-copy-mask") : $("copy-flow");
    copies.forEach((el,i) => {
      if(el.parentElement !== copyParent) copyParent.append(el);
      el.style.top = (mobileLayout || autoLayout) ? "" : `calc(${copyOffset(i,0,scrollStep)}px + var(--copy-anchor))`;
    });
    const rect = document.querySelector(".world-viewport").getBoundingClientRect();
    scale = Math.min(rect.width / 1000, rect.height / 750);
    world.style.transform = `translate(-50%,-50%) scale(${scale})`;
    if (!playing && !tween) progress = progressForScroll(scrollY,scrollStep);
    lastRender = -1;
    requestFrame();
  }
  function writeScroll() {
    lastProgrammaticY = scrollForProgress(progress,scrollStep);
    window.scrollTo(0,lastProgrammaticY);
  }
  function setAutoLayout(value) {
    if(autoLayout===value) return;
    autoLayout=value;
    document.body.classList.toggle("auto-layout",value);
    fit();
    lastRender=-1;
  }
  function updatePlayControl() {
    const label=playing?"Pause story":reduced?"Next scene":progress>=4.95?"Replay story":"Play story";
    playButton.setAttribute("aria-pressed",String(playing));
    playButton.setAttribute("aria-label",label);
    playLabel.textContent=label;
    playIcon.innerHTML=playing?'<path d="M7 5h3v14H7zm7 0h3v14h-3z"/>':'<path d="m8 5 11 7-11 7Z"/>';
  }
  function setPlaying(value) {
    playing = Boolean(value && !reduced);
    if(playing) {
      tween=null;
      autoStartChapter=progress>=4.95?0:Math.round(progress);
      autoElapsed=0;
      autoStartedAt=performance.now();
      autoFrame=automaticFrame(0,autoStartChapter);
      progress=autoFrame.progress;
      setAutoLayout(true);
      writeScroll();
    }
    updatePlayControl();
    document.body.dataset.playback=playing?"playing":progress>=4.95?"ended":"paused";
    lastRender=-1;
    lastTime = 0;
    requestFrame();
  }
  function goTo(value, duration = null, resume = false) {
    userIntervened=true;autoStartPending=false;
    const target = clamp(value, 0, 5);
    if (duration === null) duration = clamp(Math.abs(target-progress)*180,220,620);
    setPlaying(false);
    setAutoLayout(false);
    if (reduced || duration === 0) {
      tween = null; progress = target;
      writeScroll();
      render(progress,performance.now());
      lastRender = progress;
      if (resume) setPlaying(true);
    } else {
      tween = {from: progress, to: target, start: performance.now(), duration, resume};
    }
    requestFrame();
  }
  function interrupt() {
    userIntervened=true;autoStartPending=false;
    if(playing) setPlaying(false);
    tween=null;
    setAutoLayout(false);
    progress=progressForScroll(scrollY,scrollStep);
    lastRender=-1;
    requestFrame();
  }
  function updateAccessibility(t) {
    const chapter = Math.round(clamp(t, 0, 5));
    if (chapter === activeChapter) return;
    activeChapter = chapter;
    document.body.dataset.chapter = chapter;
    copies.forEach((el, i) => {
      const active = i === chapter;
      el.classList.toggle("is-active", active);
    });
    navButtons.forEach((button, i) => i === chapter ? button.setAttribute("aria-current", "step") : button.removeAttribute("aria-current"));
    $("status").textContent = `Scene ${chapter + 1}: ${titles[chapter]}.`;
    $("scrubber").setAttribute("aria-valuetext", `Scene ${chapter + 1}: ${shortTitles[chapter]}`);
    if(!playing) updatePlayControl();
    if (chapter !== 4) { undoTarget = 0; undoValue = 0; updateUndoCopy(); }
  }
  function updateUndoCopy() {
    $("undo-label").textContent = undoTarget ? "Tidy again" : "Undo last tidy";
    $("record-state").textContent = undoTarget ? "Demo: 3 items restored" : "3 items filed. Locations saved.";
    $("record-check").textContent = undoTarget ? "↶" : "✓";
  }
  // Automatic playback uses the chapter clock, not its scroll position. At the
  // same stationary position native readers get a one-shot clock of their own.
  function paintPhoto(now) {
    if (activeChapter !== photoChapter) {
      photoChapter = activeChapter;
      photoStart = photoChapter===3 && !autoLayout ? now : null;
      photoElapsed = photoChapter>3 ? PHOTO_DEMO_MS : 0;
    }
    if (playing && photoChapter===3) {
      photoStart=null;
      photoElapsed = autoFrame.chapter<3 ? 0 : autoFrame.phase==="hold" ? autoFrame.holdMs : PHOTO_DEMO_MS;
    } else if (photoStart!==null && pageVisible) {
      photoElapsed=now-photoStart;
    }
    photoElapsed = reduced ? PHOTO_DEMO_MS : clamp(photoElapsed,0,PHOTO_DEMO_MS);
    if (photoElapsed>=PHOTO_DEMO_MS) photoStart=null;
    if (photoElapsed!==lastPhotoPaint) {
      lastPhotoPaint=photoElapsed;
      const {phase,scan,light,rename}=photoFrame(photoElapsed);
      const shot=$("screenshot"), mixName=ease(rename);
      if (shot.dataset.phase!==phase) {
        shot.dataset.phase=phase;
        $("photo-scan-status").textContent=phase==="original"?"":phase==="scanning"?"Reading":phase==="renaming"?"Naming":"✓";
      }
      $("scan-line").style.top=`${scan*100}%`;
      $("scan-line").style.opacity=light;
      $("old-name").style.opacity=1-mixName;
      $("old-name").style.transform=`translateY(${-mixName*10}px)`;
      $("new-name").style.opacity=mixName;
      $("new-name").style.transform=`translateY(${(1-mixName)*10}px)`;
    }
    return photoStart!==null && pageVisible;
  }
  function render(t, now) {
    updateAccessibility(t);
    copies.forEach((el, i) => {
      // Desktop copy lives outside the sticky stage: the browser scrolls it
      // natively, even between JS frames. Phone copy keeps a reserved read area.
      let opacity=(mobileLayout||autoLayout)?Number(i===activeChapter):1;
      let shift=0;
      if(autoLayout&&playing&&autoFrame?.phase==="transition") {
        const u=autoFrame.blend;
        // Mirrored fades leave just a brief, low-opacity overlap between titles.
        if(i===autoFrame.chapter) {opacity=1-clamp(u/.58);shift=-16*(1-opacity);}
        else if(i===autoFrame.chapter+1) {opacity=clamp((u-.42)/.58);shift=16*(1-opacity);}
        else opacity=0;
      }
      el.style.opacity=opacity;
      el.style.transform=autoLayout?`translate3d(0,${shift}px,0)`:"none";
      el.inert=(mobileLayout||autoLayout)&&i!==activeChapter;
      if (mobileLayout||autoLayout) el.setAttribute("aria-hidden",String(i !== activeChapter));
      else el.removeAttribute("aria-hidden");
    });
    $("scrubber").value = Math.round(t * 1000);
    $("scrub-fill").style.width = `${t / 5 * 100}%`;
    const viewT = autoLayout ? (playing ? t : Math.round(t)) : sceneForProgress(t,reduced);
    $("stage").dataset.sceneProgress = viewT.toFixed(4);
    $("stage").dataset.autoPhase = autoLayout ? (playing?autoFrame?.phase??"hold":"paused") : "manual";
    const mobile = mobileLayout;
    const [fx, fy, fs, fr] = keyframes(viewT, [[478,365,1.07,-3],[440,357,1.04,0],[280,437,.85,0],mobile ? [235,671,.51,-4] : [153,450,.72,-4],[729,466,.67,3],[808,480,.67,-2]]);
    position(frog, fx, fy, fs, fr);
    position(shadow, fx + 4, fy + 173 * fs, fs * 1.25, 0, .75);
    const idle = 1 - ramp(viewT,1.08,1.28);
    const magic = ramp(viewT,1.08,1.28) * (1-ramp(viewT,3.65,4));
    const cal = range(viewT,3.65,4.05,4.45,4.85);
    const success = ramp(viewT,4.45,4.85);
    $("pose-idle").style.opacity = idle;
    $("pose-magic").style.opacity = magic;
    $("pose-calendar").style.opacity = cal;
    $("pose-success").style.opacity = success;
    $("sun-disc").style.transform = `translate3d(${viewT * 6}px,${viewT * 7}px,0) scale(${1 - Math.min(viewT,3) * .06})`;
    $("sun-disc").style.opacity = .8 - ramp(viewT,2,3) * .5;
    $("floor").style.opacity = 1 - ramp(viewT,2.6,3.4) * .6;
    const shelfP = keyframes(viewT, [[695,380,.7,0],[760,390,.72,0],[616,382,1,1],[760,390,.8,0],[720,410,.7,0],[620,420,.4,0]]);
    position($("shelf"),...shelfP.slice(0,3),-2,shelfP[3]);
    const wandVisibility = range(viewT,.25,.8,1.08,1.28);
    position($("wand"),mix(660,230,ramp(viewT,.3,1)),mix(555,360,ramp(viewT,.3,1)),.9,mix(69,-19,ramp(viewT,.3,1)),wandVisibility);
    const flight = range(viewT,1.0,1.25,1.9,2.1);
    $("magic-trails").style.opacity = flight * .7;
    $("magic-trails").style.strokeDashoffset = `${-t * 120}`;

    objects.forEach((obj, i) => {
      const lift = ramp(viewT,.55,1.05);
      const gather = ramp(viewT,1.08 + i*.025,1.83 + i*.012);
      const arc = Math.sin(gather * Math.PI) * (140 + (i % 3) * 45);
      let x = mix(obj.x, obj.slotX, gather);
      let y = mix(obj.y - lift * 30, obj.slotY, gather) - arc;
      let s = mix(obj.size, .16, gather), r = mix(obj.r,0,gather);
      let op = 1 - ramp(gather,.78,1);
      if (i < 3 && viewT > 3.55 && viewT < 4.7 && undoValue > 0) {
        const u = ease(undoValue);
        x = mix(465, [235,110,390][i],u);
        y = mix(335,[585,420,612][i],u) - Math.sin(u*Math.PI)*145;
        s = mix(.15,.7,u); r = mix(0,obj.r,u); op = ramp(u,0,.25) * range(viewT,3.6,3.85,4.45,4.75);
      }
      obj.el.style.zIndex = (i < 3 && undoValue > .01) ? "12" : "7";
      position(obj.el,x,y,s,r,op);
    });
    sparks.forEach((spark,i) => {
      const burst = flight + range(viewT,.5,.8,1.0,1.3) * .3;
      const x = 385 + Math.cos(spark.angle + viewT*.6) * spark.radius;
      const y = 325 + Math.sin(spark.angle + viewT*.6) * spark.radius * .7;
      position(spark.el,x,y,.6 + (i%3)*.4,viewT*35,burst*(.3+(i%4)*.15));
    });
    const shot = range(viewT,2.45,2.92,3.3,3.92);
    position($("screenshot"),mix(620,545,ramp(viewT,2.4,3)),mix(400,320,ramp(viewT,2.4,3)),mix(.75,mobile?1.15:1,ramp(viewT,2.4,3)),mix(7,-2,ramp(viewT,2.4,3)),shot);
    const cp = range(viewT,3.45,3.93,4.25,4.87);
    position($("calendar"),mix(560,425,ramp(viewT,3.4,4)),mix(375,333,ramp(viewT,3.4,4)),mix(.75,1,ramp(viewT,3.4,4)),mix(6,-4,ramp(viewT,3.4,4)),cp);
    const ap = ramp(viewT,4.42,4.96);
    position($("app-window"),mix(495,480,ap),mix(360,312,ap),mix(.2,.89,ap),mix(-9,-3,ap),ap);
  }
  function requestFrame() { if (!frame) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0;
    const dt = lastTime ? Math.min(50,now-lastTime) : 0;
    lastTime = now;
    if (tween) {
      const u = clamp((now-tween.start)/tween.duration);
      progress = mix(tween.from,tween.to,ease(u));
      writeScroll();
      if (u === 1) { const resume = tween.resume; tween = null; if(resume) setPlaying(true); }
    } else if (playing && pageVisible) {
      autoElapsed=Math.max(0,now-autoStartedAt);
      autoFrame=automaticFrame(autoElapsed,autoStartChapter);
      if(progress!==autoFrame.progress) {
        progress=autoFrame.progress;
        writeScroll();
      }
      if(autoFrame.phase==="transition") lastRender=-1;
      if(autoFrame.done) setPlaying(false);
    }
    if (Math.abs(undoTarget - undoValue) > .001) {
      undoValue = reduced ? undoTarget : mix(undoValue,undoTarget,1-Math.exp(-dt/220));
      lastRender = -1;
    } else undoValue = undoTarget;
    if (progress !== lastRender) { render(progress,now); lastRender = progress; }
    const renaming = paintPhoto(now);
    if (playing || tween || renaming || Math.abs(undoTarget-undoValue) > .001) requestFrame();
    else lastTime = 0;
  }
  function syncReduced() {
    document.body.classList.toggle("reduced",reduced);
    $("motion").setAttribute("aria-pressed",String(reduced));
    $("motion").textContent = reduced ? "Enable full motion" : "Reduce motion";
    if (reduced) { setPlaying(false); tween = null; }
    if (reduced) { playLabel.textContent = "Next scene"; playButton.setAttribute("aria-label","Next scene"); }
    lastRender = -1; requestFrame();
  }
  window.addEventListener("scroll",() => {
    if(autoLayout&&lastProgrammaticY!==null&&Math.abs(scrollY-lastProgrammaticY)>6) interrupt();
    if (!playing && !tween) { progress = progressForScroll(scrollY,scrollStep); requestFrame(); }
    $("transport").classList.toggle("is-hidden",scrollY > maxScroll + innerHeight*.45);
  },{passive:true});
  window.addEventListener("resize",fit,{passive:true});
  window.addEventListener("wheel",interrupt,{passive:true});
  window.addEventListener("touchstart",event=>{
    if(!event.target.closest?.("#transport,#font-picker")) interrupt();
  },{passive:true});
  document.addEventListener("visibilitychange",() => {
    pageVisible = !document.hidden;
    if (!pageVisible) { setPlaying(false); tween = null; photoStart=null; }
    else if(autoStartPending&&!userIntervened&&!reduced) {autoStartPending=false;setPlaying(true);}
  });
  document.addEventListener("pointerdown",event=>{
    if(playing&&event.target.closest("#story-scroll")&&!event.target.closest("#transport")) {
      userIntervened=true;autoStartPending=false;setPlaying(false);
    }
  });
  document.addEventListener("keydown",(event) => {
    if (event.target.matches("input,button,a,summary,textarea,select,[contenteditable=true]") || $("product-dialog").open) return;
    if (scrollY > maxScroll + $("stage").clientHeight*.3) return;
    if (event.code === "Space") { event.preventDefault(); togglePlay(); }
    else if (event.key === "ArrowRight") { event.preventDefault(); goTo(Math.min(5,activeChapter+1)); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); goTo(Math.max(0,activeChapter-1)); }
    else if (["ArrowDown","ArrowUp","PageDown","PageUp","Home","End"].includes(event.key)) interrupt();
  });
  function togglePlay() {
    tween = null;
    if (reduced) { goTo(progress >= 4.95 ? 0 : Math.min(5,activeChapter+1),0); return; }
    userIntervened=true;autoStartPending=false;
    setPlaying(!playing);
  }
  $("play").addEventListener("click",togglePlay);
  document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click",() => goTo(Number(button.dataset.go))));
  document.querySelector(".brand").addEventListener("click",event => { event.preventDefault(); goTo(0); });
  document.querySelectorAll('a[href="#transcript"],a[href="#frog-story"]').forEach(link => link.addEventListener("click",interrupt));
  $("scrubber").addEventListener("input",event => goTo(Number(event.target.value)/1000,0));
  $("motion").addEventListener("click",() => { reduced = !reduced; syncReduced(); });
  reduceQuery.addEventListener("change",event => { reduced = event.matches; syncReduced(); });
  $("undo").addEventListener("click",() => { setPlaying(false); tween=null; undoTarget = undoTarget ? 0 : 1; updateUndoCopy(); requestFrame(); });
  $("rename").addEventListener("click",() => { setPlaying(false); tween=null; photoStart=performance.now(); requestFrame(); });
  $("product").addEventListener("click",() => { userIntervened=true;autoStartPending=false;setPlaying(false); $("product-dialog").showModal(); });
  $("close-dialog").addEventListener("click",() => $("product-dialog").close());
  $("product-dialog").addEventListener("click",event => { if(event.target === $("product-dialog")) { const r=event.target.getBoundingClientRect(); if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) event.target.close(); } });
  const defaultFont=document.body.dataset.font;
  function selectFont(name) {
    const selected=fontNames.includes(name)?name:defaultFont;
    document.body.dataset.font=selected;
    document.querySelectorAll("[data-font-choice]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.fontChoice===selected)));
  }
  selectFont(parameters.get("font"));
  document.querySelectorAll("[data-font-choice]").forEach(button=>button.addEventListener("click",()=>{
    userIntervened=true;autoStartPending=false;setPlaying(false);
    selectFont(button.dataset.fontChoice);
    const url=new URL(location.href);url.searchParams.set("font",button.dataset.fontChoice);history.replaceState(null,"",url);
    $("font-picker").open=false;
    $("font-picker").querySelector("summary").focus();
  }));
  $("font-picker").addEventListener("toggle",()=>{
    if($("font-picker").open) {userIntervened=true;autoStartPending=false;setPlaying(false);}
  });
  syncReduced(); fit();
  if (readingSection()) document.querySelector(location.hash)?.scrollIntoView();
  Promise.all([...document.querySelectorAll("#stage img")].map(img => img.decode().catch(() => {}))).then(() => {
    document.body.dataset.ready="true";fit();
    if(parameters.get("autoplay")!=="0"&&!reduced&&!userIntervened&&!readingSection()) {
      if(document.hidden) autoStartPending=true;else setPlaying(true);
    }
  });
})();
