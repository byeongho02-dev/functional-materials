const SDK='https://accounts.google.com/gsi/client';
let sdkPromise;
function loadSDK(){
  if(window.google?.accounts?.id)return Promise.resolve(window.google.accounts.id);
  if(sdkPromise)return sdkPromise;
  sdkPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=SDK;script.async=true;script.defer=true;
    let timer;const fail=()=>{clearTimeout(timer);script.remove();sdkPromise=null;reject(new Error('구글 로그인 화면을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.'));};
    script.onload=()=>{clearTimeout(timer);window.google?.accounts?.id?resolve(window.google.accounts.id):fail();};script.onerror=fail;
    timer=setTimeout(fail,12000);document.head.append(script);
  });return sdkPromise;
}
// Only the server decides whether a Google credential is accepted or has any role.
export class GoogleSignIn{
  constructor({root,status,error,retry,api,onAuthenticated}){
    Object.assign(this,{root,status,error,retry,api,onAuthenticated});this.generation=0;
    this.retry.addEventListener('click',()=>this.show(this.settings));
    this.resize=new ResizeObserver(()=>{if(this.ready&&!this.busy)this.render();});this.resize.observe(root);
  }
  hide(){this.generation++;this.ready=false;this.busy=false;this.root.replaceChildren();this.root.hidden=true;this.root.removeAttribute('aria-busy');this.error.hidden=true;}
  render(){
    const width=Math.max(200,Math.min(400,Math.floor(this.root.clientWidth)));if(this.width===width&&this.root.childElementCount)return;this.width=width;
    this.root.replaceChildren();this.sdk.renderButton(this.root,{type:'standard',theme:'outline',size:'large',text:'signin_with',shape:'rectangular',width,locale:'ko'});
  }
  async show(settings){
    this.hide();this.settings=settings;const generation=this.generation;
    this.status.textContent=settings.configured?'구글 로그인 화면을 준비하고 있습니다.':'구글 로그인 연결을 준비하고 있습니다. 설정이 완료되면 이 화면에서 로그인할 수 있습니다.';this.retry.hidden=true;
    if(!settings.configured)return;
    try{
      const sdk=await loadSDK();if(generation!==this.generation)return;
      const challenge=await this.api('/google/challenge',{method:'POST',body:{}});if(generation!==this.generation)return;
      this.sdk=sdk;this.sdk.initialize({client_id:settings.clientId,nonce:challenge.nonce,ux_mode:'popup',auto_select:false,context:'signin',use_fedcm_for_button:true,callback:response=>this.accept(response,generation)});
      this.root.hidden=false;this.ready=true;this.width=null;this.render();this.status.textContent='사용할 구글 계정을 선택해 주세요.';
    }catch(error){if(generation===this.generation)this.failed(error);}
  }
  failed(error){this.ready=false;this.root.replaceChildren();this.root.hidden=true;this.error.textContent=error.message;this.error.hidden=false;this.retry.hidden=false;this.status.textContent='로그인을 다시 시도할 수 있습니다.';}
  async accept(response,generation){
    if(generation!==this.generation||this.busy)return;
    this.busy=true;this.root.setAttribute('aria-busy','true');this.status.textContent='구글 계정을 확인하고 있습니다.';
    try{
      if(typeof response?.credential!=='string')throw new Error('구글 계정을 선택한 뒤 다시 로그인해 주세요.');
      await this.api('/google/login',{method:'POST',body:{credential:response.credential}});
      if(generation!==this.generation)return;
      this.sdk.disableAutoSelect();await this.onAuthenticated();
    }catch(error){if(generation===this.generation)this.failed(error);}
    finally{this.busy=false;this.root.removeAttribute('aria-busy');}
  }
  signedOut(){window.google?.accounts?.id?.disableAutoSelect();this.hide();}
}
