// Classic script. All instance geometry is relative to the same 752 x 302 design.
(() => {
  const wood = new URL('wood.png',document.currentScript.src).href;
  const ns='http://www.w3.org/2000/svg';
  const template=document.createElement('template');
  template.innerHTML=`
    <style>
      :host{display:block;position:relative;aspect-ratio:752/302;pointer-events:none;user-select:none;container-type:inline-size}
      *{box-sizing:border-box;position:absolute}
      .wood{width:100%;height:100%;inset:0;filter:drop-shadow(0 1cqw .75cqw #2c0a04aa)}
      .face,.ring{left:20.3%;top:62.2%;transform:translate(-50%,-50%);aspect-ratio:1;border-radius:50%}
      .face{width:17.7%;overflow:hidden;display:grid;place-items:center;color:white;background:var(--avatar-color,#197adb);font:bold 10cqw/1 system-ui}
      .face img{width:100%;height:100%;object-fit:cover;inset:0}
      .ring{width:19.7%;box-shadow:0 .55cqw .5cqw #43140399,inset 0 0 0 .18cqw #aa4400,inset 0 0 0 .42cqw #ffc300,inset 0 .65cqw .23cqw .19cqw #fff9ac,inset 0 -.7cqw .2cqw .22cqw #ffc002,inset 0 0 0 1.05cqw #ffbd00,inset 0 0 0 1.24cqw #bc4b00}
      .icon{left:67.5%;top:38%;width:25%;height:51%;object-fit:contain;transform:rotate(3deg);filter:drop-shadow(0 .8cqw .48cqw #3b0d0088)}
      .title{inset:0;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 .6cqw .4cqw #290a00a6);transform:translate(var(--kzs-banner-text-x,1%),var(--kzs-banner-text-y,-2.7%)) scale(var(--kzs-banner-text-w,100%))}
      .title *{position:static}
      [hidden],:host([hide-wood]) .wood,:host([hide-title]) .title,:host([hide-icon]) .icon,:host([hide-photo]) .face,:host([hide-frame]) .ring{display:none}
    </style>
    <img class="wood" alt="">
    <div class="face"></div>
    <div class="ring"></div>
    <svg class="title" viewBox="0 0 752 302" aria-hidden="true">
      <defs>
        <linearGradient id="letters" x2="0" y2="1"><stop stop-color="white"/><stop offset=".75" stop-color="#f8fcff"/><stop offset="1" stop-color="#d6e5ff"/></linearGradient>
        <linearGradient id="edge" x2="0" y2="1"><stop stop-color="#196aff"/><stop offset=".4" stop-color="#0c38c6"/><stop offset="1" stop-color="#040b65"/></linearGradient>
        <g id="glyphs"></g>
      </defs>
      <g stroke-linejoin="round" stroke-linecap="round" paint-order="stroke fill">
        <use href="#glyphs" y="7" stroke="#08032e" stroke-width="18" fill="#08032e"/>
        <use href="#glyphs" stroke="#00124c" stroke-width="17" fill="#00124c"/>
        <use href="#glyphs" stroke="url(#edge)" stroke-width="14" fill="url(#letters)"/>
        <use href="#glyphs" stroke="#fff" stroke-width="1" fill="url(#letters)"/>
      </g>
    </svg>
    <img class="icon" alt="">`;

  // Individually drawn rounded letters follow option 1's tilted Toys wordmark.
  const toys='M248 151 Q245 141 256 138 L292 132 Q305 130 305 142 Q306 151 296 152 L286 154 L294 197 Q296 209 285 211 Q274 214 272 202 L264 158 L259 159 Q249 161 248 151 Z '+
    'M299 178 A30 30 0 1 0 359 178 A30 30 0 1 0 299 178 Z M319 178 A10 11 0 1 0 339 178 A10 11 0 1 0 319 178 Z '+
    'M362 162 Q357 152 367 147 Q377 143 382 154 L392 177 L405 154 Q411 144 421 150 Q429 155 423 166 L391 223 Q385 234 375 228 Q366 223 372 213 L380 199 Z '+
    'M485 166 Q489 174 481 178 Q477 181 469 175 Q457 168 453 174 Q450 178 466 183 Q488 190 480 207 Q473 224 446 217 Q423 212 427 200 Q430 191 441 197 Q455 205 460 201 Q465 196 450 192 Q429 186 433 168 Q438 150 462 153 Q478 154 485 166 Z';
  class CategoryBanner extends HTMLElement {
    constructor(){
      super();
      this.attachShadow({mode:'open'}).append(template.content.cloneNode(true));
      this.q=s=>this.shadowRoot.querySelector(s);
      this.q('.wood').src=wood;
    }
    update({category,iconUrl,profile,lines,renderAvatar}){
      const name=category||'All Rewards';
      const key=JSON.stringify([name,iconUrl,profile?.id,profile?.name,profile?.photoUrl,profile?.avatarColor,lines]);
      if(this.key===key)return;
      this.key=key;
      this.setAttribute('role','img');
      this.setAttribute('aria-label',[profile?.name,name].filter(Boolean).join(' — '));
      const face=this.q('.face'), icon=this.q('.icon');
      face.style.setProperty('--avatar-color',profile?.avatarColor||'#247aca');
      const fallback=()=>face.textContent=(profile?.name||'?').charAt(0).toUpperCase();
      if(renderAvatar && profile)renderAvatar(face,profile);
      else if(profile?.photoUrl){
        const photo=new Image();
        photo.alt='';
        photo.onerror=()=>{if(face.contains(photo))fallback()};
        face.replaceChildren(photo);
        photo.src=profile.photoUrl;
      }else fallback();
      icon.hidden=!iconUrl;
      icon.onerror=()=>{icon.hidden=true};
      if(iconUrl)icon.src=iconUrl;
      else icon.removeAttribute('src');
      const g=this.q('#glyphs');
      g.replaceChildren();
      if(name==='Toys'){
        const path=document.createElementNS(ns,'path');
        path.setAttribute('d',toys);
        path.setAttribute('fill-rule','evenodd');
        g.append(path);
        return;
      }
      const rows=lines?.length?lines:name==='Art and Crafts'?['Arts &','Crafts']:name==='Special Rewards'?['Special','Rewards']:name==='All Rewards'?['All','Rewards']:[name];
      rows.forEach((row,i)=>{
        const t=document.createElementNS(ns,'text');
        t.textContent=row;
        t.setAttribute('text-anchor','middle');
        t.setAttribute('x',iconUrl?366:457);
        t.setAttribute('y',rows.length===1?202:169+i*59);
        t.setAttribute('font-family','Arial Rounded MT Bold, Trebuchet MS, Arial, sans-serif');
        t.setAttribute('font-weight','1000');
        t.setAttribute('font-size',rows.length===1?83:53);
        t.setAttribute('textLength',Math.min(iconUrl?246:384,row.length*(rows.length===1?54:39)));
        t.setAttribute('lengthAdjust','spacingAndGlyphs');
        g.append(t);
      });
    }
  }
  if(!customElements.get('kz-category-banner'))customElements.define('kz-category-banner',CategoryBanner);
})();
