// The original 1448 x 1086 illustration supplies every key, leaf and rail.
// The live app's semantic buttons retain focus, speech and click handling.
function mountWoodland(root){
 const box=root.querySelector('.signin-inner'),art=box.querySelector('.wood-art')
 const surface=box.querySelector('.wood-surface')
 const keys=Array.from(box.querySelectorAll('.abc-key'))
 const place=(element,x,y,w,h)=>Object.assign(element.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
 let enabled=null
 function reveal(){root.classList.remove('woodland-loading')}
 function paint(){
  if(!enabled)return
  if(!art.naturalWidth){
   if(art.complete)reveal() // A failed image must leave sign-in usable.
   return
  }
  if(keys.length!==28)return reveal()
  const ctx=surface.getContext('2d')
  if(!ctx)return reveal()
  root.classList.add('woodland-ready')
  const W=box.clientWidth,H=box.clientHeight
  if(!W||!H)return
  const dpi=Math.min(window.devicePixelRatio||1,3,4096/Math.max(W,H))
  surface.width=Math.round(W*dpi);surface.height=Math.round(H*dpi)
  ctx.scale(surface.width/W,surface.height/H)
  ctx.imageSmoothingQuality='high'
  function draw(x,y,w,h,l,t,a,b){ctx.drawImage(art,x,y,w,h,l,t,a,b)}
  function roundedRect(x,y,w,h,r){
   if(ctx.roundRect)return ctx.roundRect(x,y,w,h,r)
   // Older iPads support arcTo before roundRect.
   ctx.moveTo(x+r,y)
   ctx.arcTo(x+w,y,x+w,y+h,r)
   ctx.arcTo(x+w,y+h,x,y+h,r)
   ctx.arcTo(x,y+h,x,y,r)
   ctx.arcTo(x,y,x+w,y,r)
   ctx.closePath()
  }
  const portrait=W/H<1.03
  const phonePortrait=W<=500 && W<H
  const scale=portrait?Math.min(W/1024,H/1086):Math.min(W/1448,H/1086)
  // Keep tablet landscape on the complete illustration. Distribute the small
  // extra width across the picture and its matching touch coordinates.
  const tablet=W/H>1448/1086 && W/H<=1.5 && scale*116>=44
  const stretch=tablet?W/(1448*scale):1
  if(tablet)ctx.scale(stretch,1)
  const left=tablet?0:(W-1448*scale)/2,top=portrait?0:(H-1086*scale)/2
  // The meadow fills the screen edge to edge independently of the keyboard scale.
  const wide=left>.01&&!portrait
  if(top>.01&&!portrait){
    draw(0,0,1448,10,0,0,W,top+1)
    draw(0,1060,1448,26,0,H-top-1,W,top+1)
  }
  const copy=(x,y,w,h)=>draw(x,y,w,h,left+x*scale,top+y*scale,w*scale,h*scale)
  if(wide||phonePortrait){
   // Draw the original controls at their native proportions. No repeated edge strips.
   ctx.save()
   ctx.translate(left,top)
   ctx.scale(scale,scale)
   if(wide){
    ctx.save()
    ctx.beginPath()
    roundedRect(49,374,1349,667,133)
    ctx.clip()
    draw(0,0,1448,1086,0,0,1448,1086)
    ctx.restore()
   }
   const piece=path=>{
    ctx.save();ctx.clip(new Path2D(path))
    draw(0,0,1448,1086,0,0,1448,1086);ctx.restore()
   }
   // Outline clips in the 1448 x 1086 artwork: Kid, Zone, name, your, Type.
   // Leave all surrounding sky transparent so the meadow is continuous.
   piece('M652,52 649,47 647,41 642,34 629,22 623,19 617,17 614,17 612,15 589,13 588,14 580,14 579,15 571,15 570,16 567,16 555,22 553,25 551,25 548,22 538,18 524,18 517,21 513,24 509,30 505,27 496,23 484,23 478,25 471,29 469,31 469,33 464,37 458,33 450,30 438,30 437,31 434,31 427,34 423,37 418,43 414,52 414,64 415,65 415,71 416,72 416,76 417,77 417,81 418,82 418,86 419,87 419,91 420,92 423,111 424,112 424,115 426,119 427,125 430,131 432,133 433,136 438,138 446,144 447,143 459,144 470,140 479,132 483,132 488,135 494,137 506,137 516,133 522,128 525,128 527,130 533,132 548,132 551,130 553,130 559,124 562,124 566,127 572,129 575,129 576,130 593,130 594,129 607,128 608,127 611,127 617,125 632,117 643,106 651,92 652,86 653,85 653,81 654,80 654,63 653,62Z')
   piece('M670,31 670,34 669,35 669,50 670,51 670,54 672,58 681,67 681,68 671,82 669,88 669,104 673,114 679,120 688,125 700,126 701,127 737,127 738,126 745,126 755,122 763,115 765,115 773,121 781,125 787,126 788,127 792,127 793,128 801,128 802,129 805,129 806,128 818,127 827,124 836,119 841,115 850,125 855,128 862,129 863,130 874,130 880,127 882,127 889,121 891,121 901,130 913,134 926,133 938,127 947,135 959,139 978,141 979,142 987,142 988,143 1001,142 1012,137 1018,131 1023,122 1023,119 1024,118 1024,109 1019,98 1021,96 1023,90 1023,81 1031,71 1034,64 1034,52 1033,51 1033,48 1030,43 1024,37 1019,34 1013,32 1010,32 1006,30 990,28 989,27 982,27 981,26 966,26 960,28 951,34 949,32 948,29 941,23 935,21 930,21 929,20 921,20 920,21 914,22 910,24 905,30 901,33 898,28 892,22 884,18 881,18 880,17 866,17 856,21 850,28 850,30 847,32 838,23 828,18 816,14 807,14 806,13 802,13 800,14 799,13 798,14 794,14 793,15 786,16 773,22 766,28 764,28 761,22 757,18 749,14 746,14 745,13 732,13 731,12 711,12 710,13 694,13 690,15 684,16 679,19 674,24Z')
   piece('M797,157 797,185 798,187 803,191 812,191 818,186 822,191 825,192 832,191 837,187 842,191 848,192 849,193 853,193 857,191 861,193 866,193 871,190 876,193 883,193 889,189 891,192 895,194 900,194 907,190 911,194 918,195 923,193 924,191 926,190 933,195 936,195 937,196 950,196 958,192 960,187 959,186 959,182 962,177 962,170 958,162 954,159 947,156 936,156 931,158 926,162 920,156 915,154 907,154 904,156 902,156 900,154 897,153 889,153 888,154 885,154 884,153 876,153 873,155 871,155 869,153 866,152 862,152 861,153 847,152 842,154 836,159 833,155 828,152 825,152 824,151 818,151 817,152 804,151 800,153Z')
   piece('M651,194 653,199 657,202 660,203 670,202 677,196 682,187 684,181 686,179 692,187 697,190 700,190 701,191 712,191 720,187 724,183 730,189 735,191 743,191 744,190 754,191 759,188 765,191 771,191 776,188 778,184 778,172 784,170 788,166 789,164 789,157 787,153 782,150 778,150 777,151 765,150 762,151 760,153 754,150 749,150 746,151 742,155 739,152 735,150 730,150 725,152 722,156 713,151 709,151 708,150 699,151 694,153 692,155 686,151 677,151 673,154 671,158 670,158 668,154 663,151 657,151 654,152 649,158 650,166 659,182 658,184 656,184 652,188Z')
   piece('M491,156 491,162 493,166 498,169 502,169 504,171 504,186 505,187 505,190 509,195 512,196 519,196 525,192 526,190 525,168 526,167 529,168 536,183 538,185 538,186 535,188 532,192 531,197 533,202 536,205 539,206 547,206 552,204 559,196 564,184 566,185 566,198 567,200 572,204 581,204 585,201 588,193 596,192 604,185 610,189 617,192 628,192 629,191 632,191 636,189 639,186 640,184 639,176 641,174 642,171 641,164 637,157 633,154 628,152 616,152 609,155 604,160 603,160 600,156 594,153 590,153 589,152 582,153 581,154 578,153 572,153 569,154 567,156 564,154 557,154 553,156 551,160 549,161 547,158 543,155 537,155 533,149 529,147 523,147 522,148 499,149 496,150Z')
   piece('M366 180 A49 46 0 1 0 464 180 A49 46 0 1 0 366 180')
   piece('M402 269 Q426 219 497 218 L951 218 Q1022 218 1042 267 L1067 221 L1075 251 L1115 242 L1096 273 Q1130 278 1145 309 L1108 316 L1118 342 L1050 324 Q1024 370 958 370 L490 370 Q423 370 399 325 L342 355 L366 322 L319 310 Q337 276 375 274 L351 253 L384 254 L388 233 Z')
   ctx.restore()
  }else if(!portrait)copy(0,0,1448,1086)
  else {
   // Preserve the centered prompt and sign. Fit both canopies into the side
   // margins, mirroring the unmarked left tree so only the live lock appears.
   const edge=left+300*scale, height=374*scale
   draw(300,0,848,374,edge,0,W-2*edge,height)
   draw(0,0,300,374,0,0,edge+.5,height)
   ctx.save();ctx.translate(W,0);ctx.scale(-1,1)
   draw(0,0,300,374,0,0,edge+.5,height);ctx.restore()
  }
  // The printed cursor begins at y=252. Leave a sampling margin around
  // the sample name and cursor, inside the bevel, at every screen scale.
  const fieldTop=top+249*scale, fieldBottom=top+335*scale
  const blue=ctx.createLinearGradient(0,fieldTop,0,fieldBottom)
  blue.addColorStop(0,'#004ac1')
  blue.addColorStop(.12,'#0048c0')
  blue.addColorStop(.36,'#003eb2')
  blue.addColorStop(.60,'#0038a7')
  blue.addColorStop(.92,'#0035a0')
  blue.addColorStop(1,'#0035a1')
  ctx.save()
  ctx.fillStyle=blue
  ctx.fillRect(left+624*scale,fieldTop,206*scale,fieldBottom-fieldTop)
  ctx.restore()
  const pin=(el,x,y,w,h)=>place(el,(left+x*scale)*stretch,top+y*scale,w*scale*stretch,h*scale)
  pin(root.querySelector('.signin-name'),471,250,504,89)
  pin(root.querySelector('.voice-btn'),364,126,104,100)
  const lock=root.querySelector('#parent-entry-btn')
  // On the complete illustration the original lock is baked into the tree.
  // Mirror the opposite canopy to clear it when moving it up on taller screens.
  if(!portrait && !wide && top<1 && scale*116>=44){
   pin(lock,1317,6,116,130)
  }else{
   if(!portrait && !wide){
    ctx.save()
    ctx.translate(W,top);ctx.scale(-scale,scale)
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(280,0);ctx.lineTo(280,85)
    ctx.lineTo(170,175);ctx.lineTo(0,250);ctx.closePath();ctx.clip()
    draw(0,0,280,250,0,0,280,250);ctx.restore()
   }
   // Position the artwork and PIN button in the same safe-area coordinates.
   const w=Math.max(44,116*scale),h=w*130/116
   const x=W-w-Math.max(5,15*scale),y=Math.max(5,6*scale)
   ctx.save();ctx.translate(x,y);ctx.scale(w/116,h/130);ctx.translate(-1317,-6)
   ctx.clip(new Path2D('M1328 60 L1340 51 Q1340 14 1376 14 Q1412 14 1414 52 L1424 61 L1424 115 Q1421 126 1406 126 H1343 Q1328 126 1328 110 Z M1354 51 Q1354 29 1376 29 Q1399 29 1399 51 Z'),'evenodd')
   draw(1317,6,116,130,1317,6,116,130);ctx.restore()
   place(lock,x,y,w,h)
  }
  // Mask only the sample X hint with the edges of the neighboring Y key.
  function neutralX(x,y,w,h){
   ctx.save();ctx.beginPath();ctx.rect(x,y,w,h)
   ctx.rect(x+w*.23,y+h*.19,w*.54,h*.62);ctx.clip('evenodd')
   draw(647,839,155,142,x,y,w,h);ctx.restore()
  }
  if(!portrait){
   neutralX(left+492*scale,top+839*scale,155*scale,142*scale)
   keys.forEach((key,i)=>pin(key,184+(i%7)*154.75,435+Math.floor(i/7)*135.5,151,133))
  }else{
   // Reflow the same key artwork in ABC order. A phone gets four columns.
   const cols=W/H<.72?4:7,rows=28/cols
   const start=Math.floor(374*scale),height=H-start
   const sx=[0,180,1270,1448],sy=[374,432,983,1086]
   const dx=[0,.083*W,.917*W,W],dy=[start,start+.076*height,H-.126*height,H]
   for(let r=0;r<3;r++)for(let c=0;c<3;c++){
    if(r===1&&c===1)continue
    const sw=sx[c+1]-sx[c],sh=sy[r+1]-sy[r]
    const dw=dx[c+1]-dx[c]+.5,dh=dy[r+1]-dy[r]+.5
    if(phonePortrait){
     // Clip the keyboard in source coordinates so the surrounding trees
     // and grass never stretch along with the wooden frame.
     ctx.save()
     ctx.translate(dx[c],dy[r])
     ctx.scale(dw/sw,dh/sh)
     ctx.translate(-sx[c],-sy[r])
     ctx.beginPath()
     roundedRect(49,374,1349,667,133)
     ctx.clip()
     draw(sx[c],sy[r],sw,sh,sx[c],sy[r],sw,sh)
     ctx.restore()
    }else draw(sx[c],sy[r],sw,sh,dx[c],dy[r],dw,dh)
   }
   const keyW=(dx[2]-dx[1])/cols,keyH=(dy[2]-dy[1])/rows
   keys.forEach((key,i)=>{
    const x=dx[1]+(i%cols)*keyW,y=dy[1]+Math.floor(i/cols)*keyH
    draw(182+(i%7)*154.75,433+Math.floor(i/7)*135.5,154.75,135.5,x,y,keyW+.5,keyH+.5)
    if(i===23)neutralX(x,y,keyW,keyH)
    place(key,x,y,keyW,keyH)
   })
  }
  art.style.visibility='hidden'
  reveal()
 }
 art.addEventListener('load',paint)
 art.addEventListener('error',()=>{if(enabled)reveal()})
 new ResizeObserver(paint).observe(box)
 return function updateWoodland(configured){
  if(enabled===configured)return
  enabled=configured
  if(enabled){
   root.classList.add('woodland-loading')
   paint()
   return
  }
  reveal()
  root.classList.remove('woodland-ready')
  for(const el of [...keys,root.querySelector('.signin-name'),root.querySelector('.voice-btn'),root.querySelector('#parent-entry-btn')]){
   for(const prop of ['left','top','width','height'])el.style.removeProperty(prop)
  }
 }
}
