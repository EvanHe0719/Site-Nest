(() => {
  const sessions=new WeakMap();
  const equal=(a,b)=>JSON.stringify({...a,expanded:undefined})===JSON.stringify({...b,expanded:undefined});
  function begin(modal,key,adapter) {
    if(!window.siteNest?.getFormDraft)return;
    const previous=sessions.get(modal);
    if(previous){previous.detached=true;clearTimeout(previous.timer);}
    let banner=modal.querySelector('.form-draft-notice');
    if(!banner){banner=document.createElement('div');banner.className='form-draft-notice';banner.setAttribute('role','status');modal.querySelector('.modal-header').after(banner);}
    banner.replaceChildren();
    const base=adapter.read();
    const s={key,base,revision:0,adapter,modified:false,detached:false,conflict:false,tail:Promise.resolve(),timer:null,
      dirty:()=>!equal(adapter.read(),s.base),
      message:text=>{if(!s.detached)banner.textContent=text;},
    };
    sessions.set(modal,s);
    s.ready=Promise.resolve(previous?.tail).catch(()=>undefined).then(()=>window.siteNest.getFormDraft(key)).then(result=>{
      s.revision=result.revision;
      if(s.detached)return;
      if(!result.data){s.message('未保存的修改会加密保存在本机草稿中。');return;}
      if(!s.modified&&equal(result.data.base,base)){
        adapter.apply(result.data.values);s.message('已恢复本机草稿，请核对后保存。');return;
      }
      s.conflict=true;
      banner.textContent='这里有旧草稿；当前内容或原记录已变化，请先选择。';
      const restore=document.createElement('button');restore.type='button';restore.className='text-button';restore.textContent='恢复旧草稿';
      restore.addEventListener('click',()=>{adapter.apply(result.data.values);s.conflict=false;s.message('旧草稿已恢复，请核对所有字段后保存。');});
      const discard=document.createElement('button');discard.type='button';discard.className='text-button';discard.textContent='保留当前输入';
      discard.addEventListener('click',async()=>{try{await s.discard();s.conflict=false;s.base=base;await s.flush();}catch{s.message('旧草稿未能清除，请稍后重试。');}});
      banner.append(restore,discard);
    }).catch(()=>{s.failed=true;s.message('本机草稿读取失败，请保留输入并重新打开后重试。');});
    s.flush=()=>{
      clearTimeout(s.timer);
      const values=adapter.read();
      s.tail=s.tail.catch(()=>undefined).then(async()=>{
        await s.ready;if(s.failed||s.conflict)throw new Error('请先核对旧草稿');
        const result=await window.siteNest.saveFormDraft({key,revision:s.revision,data:equal(values,s.base)?null:{values,base:s.base}});
        s.revision=result.revision;s.message(equal(values,s.base)?'暂无未保存修改。':'草稿已加密保存在本机。');
      });return s.tail;
    };
    s.discard=()=>{
      clearTimeout(s.timer);
      s.tail=s.tail.catch(()=>undefined).then(async()=>{await s.ready;if(s.failed)throw new Error('草稿读取失败');const result=await window.siteNest.saveFormDraft({key,revision:s.revision,data:null});s.revision=result.revision;s.base=adapter.read();s.conflict=false;s.message('草稿已清除。');});return s.tail;
    };
    if(!modal.dataset.formDraftEvents){
      modal.dataset.formDraftEvents='true';
      const changed=event=>{const current=sessions.get(modal);if(!current||!event.target.closest('form')||event.target.closest('.form-draft-notice'))return;
        current.modified=true;if(current.conflict)return;clearTimeout(current.timer);current.message('正在保存本机草稿…');current.timer=setTimeout(()=>void current.flush().catch(()=>current.message('草稿未能保存，输入仍在，请不要直接退出应用。')),180);};
      modal.addEventListener('input',changed);modal.addEventListener('change',changed);
    }
    return s;
  }
  window.QiyeFormDrafts={begin,session:modal=>sessions.get(modal)};
})();
