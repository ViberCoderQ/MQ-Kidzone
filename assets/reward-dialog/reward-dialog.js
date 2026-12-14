// Standalone classic script. No app globals, persistence or purchase logic.
(() => {
  const base = new URL('.', document.currentScript.src);
  const coin = '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="gold" x2=".2" y2="1"><stop stop-color="#fffca3"/><stop offset=".48" stop-color="#ffcd05"/><stop offset="1" stop-color="#f78b00"/></linearGradient></defs><circle cx="32" cy="33" r="30" fill="#c55a00"/><circle cx="32" cy="31" r="29" fill="url(#gold)" stroke="#ffae00" stroke-width="2"/><circle cx="32" cy="31" r="23" fill="#ffa200" stroke="#db6200" stroke-width="2"/><path d="M32 10 39 23 54 25 43 36 45 51 32 44 19 51 21 36 10 25 25 23Z" fill="url(#gold)" stroke="#da6500" stroke-width="2" stroke-linejoin="round"/><path d="M10 18Q18 4 36 5" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"/></svg>';
  const icons = {
    voice:'<path fill="white" stroke="none" d="M2 12H8L16 5V27L8 20H2Z"/><path d="M20 11Q25 16 20 21M24 6Q34 16 24 26"/>',
    back:'<path d="M13 6 3 16 13 26M5 16H29" stroke-width="5"/>',
    cart:'<path d="M2 4H6L11 21H26L30 9H8M13 27H14M24 27H25"/>'
  };
  const icon = key => '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="white" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">'+icons[key]+'</svg>';
  class RewardDialog extends HTMLElement {
    constructor(){
      super();
      const root=this.attachShadow({mode:'open'});
      root.innerHTML=`
        <link rel="stylesheet" href="${base}reward-dialog.css">
        <dialog aria-labelledby="name" aria-describedby="price balance">
          <div class="panel" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <h2 id="name" class="layer"></h2>
          <button class="layer voice" aria-label="Read aloud">${icon('voice')}</button>
          <div class="layer photo"></div>
          <div class="layer pill" id="price">${coin}<span></span></div>
          <div class="layer pill" id="balance"><span></span></div>
          <button class="layer pill back" autofocus>${icon('back')}Back</button>
          <button class="layer pill action"><img src="${base}gift.svg" alt="">${icon('cart')}<span></span></button>
        </dialog>`;
      const q=this.q=s=>root.querySelector(s);
      this.d=q('dialog');
      q('.back').onclick=()=>this.cancel();
      this.d.oncancel=e=>{e.preventDefault();this.cancel()};
      q('.voice').onclick=()=>this.read();
      q('.action').onclick=()=>{
        if(!this.d.open || this.state!=='ready' || this.busy) return;
        this.busy=true;
        this.d.close();
        this.options.onBuy();
      };
      this.resize=new ResizeObserver(()=>this.fit());
      q('link').onload=()=>this.fit();
    }
    connectedCallback(){ this.resize.observe(this.d); }
    disconnectedCallback(){ this.resize.disconnect(); }
    cancel(){
      if(!this.d.open)return;
      this.d.close();
      this.options.onBack?.();
    }
    read(){this.options.speak?.(this.prompt)}
    show(options){
      const {name, cost, balance, picture, status, onBuy}=options;
      if(!['earning','close','ready'].includes(status) ||
          ![cost,balance].every(n=>Number.isFinite(n)&&n>=0) ||
          (status==='ready')!==(balance>=cost) || typeof onBuy!=='function')
        throw new Error('Pass a consistent pill status, price, balance and purchase callback.');
      this.options=options;
      this.busy=false;
      this.state=this.d.dataset.state=status;
      const ready=status==='ready', n=Math.abs(balance-cost);
      const words=k=>k.toLocaleString('en-US')+' coin'+(k===1?'':'s');
      const label={earning:'Keep Earning!',close:'Getting Close!',ready:'Buy'}[status];
      this.q('#name').textContent=name;
      this.q('.photo').replaceChildren(picture.cloneNode(true));
      this.q('#price span').textContent='Cost '+cost.toLocaleString('en-US');
      this.q('#balance span').textContent=ready?words(n)+' left':n.toLocaleString('en-US')+' more coin'+(n===1?'':'s');
      this.q('.action span').textContent=label;
      this.q('.action').disabled=!ready;
      this.prompt=name+' costs '+words(cost)+'. '+(ready?
        "You'll have "+words(n)+" left. Do you want to buy it?":
        'You need '+words(n)+' more. '+label);
      if(!this.d.open)this.d.showModal();
      this.fit();
      if(options.autoSpeak)this.read();
    }
    fit(){
      if(!this.d.open || !this.d.clientWidth)return;
      for(const sel of ['#name','#price span','#balance span','.action span']){
        const el=this.q(sel);
        el.style.fontSize='';
        let px=parseFloat(getComputedStyle(el).fontSize);
        while(px>11 && (el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1)){
          el.style.fontSize=--px+'px';
        }
      }
    }
  }
  customElements.define('kz-reward-dialog',RewardDialog);
})();
