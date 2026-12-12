(() => {
  const api=window.siteNest, get=id=>document.getElementById(id), modal=get('customerShortcutsModal');
  let sequence=0,busy=false,loading=false,filter='all',items=[],selected=-1,openingId='',sourceToken='';
  let editorLookup=null;
  function invalidateEditorLookup() {
    if(!editorLookup)return;
    editorLookup=null;busy=false;syncControls();
  }
  // Reading a saved link is cancelable presentation work. Closing the picker
  // must release its controls without letting the old response open an editor.
  new MutationObserver(()=>{
    if(!modal.classList.contains('is-open'))invalidateEditorLookup();
  }).observe(modal,{attributes:true,attributeFilter:['class']});
  const aliasModal=get('customerAliasesModal'),aliasInput=get('customerAliasesInput');
  let aliasTarget=null,aliasBusy=false;
  const form=get('customerShortcutForm'),aliasesForm=get('customerAliasesForm');
  const customerValues=()=>({name:get('customerShortcutName').value,url:get('customerShortcutUrl').value,workspaceId:get('customerShortcutWorkspace').value});
  const formActions=window.QiyeFormActions.bind(form,{
    actions:get('customerShortcutActions'),saveButton:get('saveCustomerShortcut'),
    dirtyMessage:'有未提交的修改',
    cancelButton:get('customerShortcutActions').querySelector('[data-close-modal]'),read:customerValues,
  });
  const aliasActions=window.QiyeFormActions.bind(aliasesForm,{
    actions:aliasesForm.querySelector('.customer-aliases-actions'),saveButton:get('saveCustomerAliases'),
    cancelButton:aliasesForm.querySelector('[data-close-modal]'),read:()=>aliasInput.value,
  });
  get('customerShortcutAddDetails').addEventListener('toggle',()=>{
    get('customerShortcutActions').hidden=!get('customerShortcutAddDetails').open;
  });
  const list=get('customerShortcutList'),feedback=document.createElement('div');
  feedback.id='customerShortcutFeedback';feedback.className='customer-shortcut-feedback';feedback.hidden=true;feedback.tabIndex=-1;
  feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
  list.before(feedback);
  const status=message=>{get('customerShortcutStatus').textContent=message;};
  function syncControls() {
    list.querySelectorAll('button').forEach(button=>{button.disabled=busy||loading;});
    list.querySelectorAll('[data-customer-shortcut-open]').forEach(button=>{
      const opening=button.dataset.customerShortcutOpen===openingId;
      button.textContent=opening?'正在打开…':'打开资料';
      button.closest('.customer-shortcut-row').classList.toggle('is-opening',opening);
    });
    modal.querySelectorAll('[data-customer-filter]').forEach(button=>{button.disabled=busy;});
    feedback.querySelectorAll('button').forEach(button=>{button.disabled=busy||loading;});
    get('customerShortcutSearch').disabled=busy;get('saveCustomerShortcut').disabled=busy;
  }
  function feedbackMessage(message='',kind='info',actions=[]) {
    const focused=feedback.contains(document.activeElement);
    feedback.replaceChildren();feedback.hidden=!message;feedback.dataset.kind=kind;
    if(!message)return;
    const text=document.createElement('p');text.textContent=message;feedback.append(text);
    if(actions.length){
      const controls=document.createElement('div');controls.className='customer-shortcut-feedback-actions';
      for(const action of actions){
        const button=document.createElement('button');button.type='button';button.className='secondary-button compact-button';
        button.textContent=action.label;button.dataset.customerFeedbackAction=action.id;
        button.addEventListener('click',()=>void action.run());controls.append(button);
      }
      feedback.append(controls);
    }
    syncControls();
    if(focused)feedback.focus();
  }
  async function preserveDraft() {
    const draft=window.QiyeFormDrafts.session(modal);await draft?.ready;
    if(draft?.dirty())await draft.flush();
  }
  async function open(item) {
    if(busy||loading||!item)return;
    const restoreFocus=modal.contains(document.activeElement);let failed=false;
    busy=true;openingId=item.id;
    feedbackMessage(`正在打开 ${item.name}…`,'loading');syncControls();
    try{await preserveDraft();await api.openCustomerShortcut({id:item.id,expectedUrl:item.url,sourceToken});}
    catch(error){failed=true;feedbackMessage(window.QiyeErrorFeedback.describe(error,{fallback:'客户资料打开未完成',retained:'搜索条件和当前输入仍在此窗口',nextStep:'请重试打开，或检查已保存的链接'}),'error',[
      {id:'retry-open',label:'重试打开',run:()=>open(item)},
      {id:'check-link',label:'检查链接',run:()=>edit(item,true)},
    ]);}
    finally{
      busy=false;openingId='';syncControls();
      if(failed&&restoreFocus&&modal.classList.contains('is-open'))feedback.querySelector('button')?.focus();
    }
  }
  async function edit(item,checkLink=false) {
    if(busy||loading||!item)return;
    const request={};editorLookup=request;
    const current=()=>editorLookup===request&&modal.classList.contains('is-open');
    busy=true;syncControls();
    try{
      await preserveDraft();
      if(!current())return;
      const state=await api.getState(),site=state.sites.find(candidate=>candidate.id===item.id);
      if(!current())return;
      if(!site){await refresh();if(current())feedbackMessage('该客户入口已删除，请重新选择。');return;}
      applyReturnedState(state);closeModal(modal,false);openEditSiteModal(site);
      const editorDraft=window.QiyeFormDrafts.session(get('addSiteModal'));
      if(checkLink)setTimeout(()=>{
        if(get('addSiteModal').classList.contains('is-open')&&window.QiyeFormDrafts.session(get('addSiteModal'))===editorDraft){get('siteUrlInput').focus();get('siteUrlInput').select();}
      },80);
    }catch(error){if(!current())return;feedbackMessage(window.QiyeErrorFeedback.describe(error,{fallback:'客户链接读取失败',retained:'搜索条件仍在此窗口',nextStep:'请点击“重新读取”'}),'error',[
      {id:'retry-check',label:'重新读取',run:()=>edit(item,checkLink)},
    ]);}
    finally{if(editorLookup===request)invalidateEditorLookup();}
  }
  function editAliases(item) {
    if(busy||loading||aliasBusy||!item)return;
    aliasTarget=item;
    get('customerAliasesTitle').textContent=`${item.name} · 客户别名`;
    get('customerAliasesTarget').textContent=`${item.workspaceName} · ${item.origin} · 客户 ${item.customerId}`;
    aliasInput.value=(item.aliases||[]).join('\n');
    get('customerAliasesStatus').textContent='';
    aliasActions.resetBaseline();
    openModal(aliasModal);
  }
  get('customerAliasesForm').addEventListener('submit',async event=>{
    event.preventDefault();if(aliasBusy||!aliasTarget||!aliasActions.begin())return;
    const target=aliasTarget;aliasBusy=true;aliasModal.setAttribute('aria-busy','true');
    get('customerAliasesStatus').textContent='正在保存…';
    let saved=false;
    try{
      const aliases=aliasInput.value.split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
      await api.updateCustomerShortcutAliases({id:target.id,expectedUrl:target.url,aliases});
      saved=true;
      aliasActions.saved();
      closeModal(aliasModal,false);await refresh();
      const button=[...list.querySelectorAll('[data-customer-shortcut-aliases]')].find(value=>value.dataset.customerShortcutAliases===target.id);
      (button||get('customerShortcutSearch')).focus();
    }catch(error){
      if(saved){
        aliasActions.saved('别名已保存 · 列表待刷新');
        get('customerAliasesStatus').textContent='别名已保存，列表暂未刷新，无需再次保存。';
        feedbackMessage('客户别名已保存，列表暂未刷新。请重新读取，无需再次保存。','info',[{id:'retry-list',label:'重新读取',run:refresh}]);
      }else{
        aliasActions.failed(error,{fallback:'客户别名保存未完成',retained:'输入已保留',nextStep:'请核对别名后点击“重试保存”'});
        get('customerAliasesStatus').textContent=window.QiyeErrorFeedback.describe(error,{fallback:'客户别名保存未完成',retained:'输入已保留',nextStep:'请核对别名后重新保存'});
      }
    }finally{aliasBusy=false;aliasModal.removeAttribute('aria-busy');}
  });
  function choose(index,focus=true) {
    selected=items.length?Math.max(0,Math.min(items.length-1,index)):-1;
    [...get('customerShortcutList').children].forEach((row,i)=>row.classList.toggle('is-selected',i===selected));
    const button=get('customerShortcutList').querySelectorAll('[data-customer-shortcut-open]')[selected];
    if(button){button.scrollIntoView({block:'nearest'});if(focus)button.focus();}
  }
  async function refresh() {
    if(!modal.classList.contains('is-open'))return;
    const request=++sequence,restoreSearch=feedback.contains(document.activeElement);loading=true;
    list.setAttribute('aria-busy','true');feedbackMessage('正在读取客户入口…','loading');syncControls();
    try{
      const all=await api.listCustomerShortcuts(get('customerShortcutSearch').value);
      if(request!==sequence||!modal.classList.contains('is-open'))return;
      items=filter==='pinned'?all.filter(item=>item.pinned):filter==='recent'
        ?all.filter(item=>item.lastOpenedAt).sort((a,b)=>Number(b.exactMatch)-Number(a.exactMatch)||b.lastOpenedAt.localeCompare(a.lastOpenedAt)).slice(0,10):all;
      selected=-1;
      list.replaceChildren();feedbackMessage();
      if(!items.length){const empty=document.createElement('p');empty.className='form-hint';empty.textContent=filter==='recent'?'还没有最近使用的客户入口。':filter==='pinned'?'还没有置顶的匹配客户。':'没有匹配的客户入口，可以修改搜索或在下方添加。';list.append(empty);}
      for(const [index,item] of items.entries()){
        const row=document.createElement('div');row.className='customer-shortcut-row';
        const copy=document.createElement('div'),title=document.createElement('strong'),description=document.createElement('small');
        title.textContent=item.name;
        description.textContent=`${item.pinned?'已置顶 · ':''}${item.workspaceName} · ${item.origin} · 客户 ${item.customerId}${item.accountId?` · 账套 ${item.accountId}`:''}${item.lastOpenedAt?` · 最近 ${new Date(item.lastOpenedAt).toLocaleDateString('zh-CN')}`:''}`;
        copy.append(title,description);
        if(item.exactMatch){const match=document.createElement('span');match.className='customer-shortcut-exact';match.textContent='精确匹配';copy.insertBefore(match,description);}
        if(item.aliases?.length){const aliases=document.createElement('small');aliases.className='customer-shortcut-alias-summary';aliases.textContent=`别名：${item.aliases.join('、')}`;copy.append(aliases);}
        const launch=document.createElement('button');launch.type='button';launch.className='secondary-button compact-button';launch.textContent='打开资料';launch.dataset.customerShortcutOpen=item.id;
        launch.addEventListener('click',()=>void open(item));launch.addEventListener('focus',()=>choose(index,false));
        const pin=document.createElement('button');pin.type='button';pin.className='text-button';pin.textContent=item.pinned?'取消置顶':'置顶';pin.dataset.actionId='customer-shortcuts.pin';pin.dataset.customerShortcutPin=item.id;pin.setAttribute('aria-pressed',String(item.pinned));pin.setAttribute('aria-label',`${item.pinned?'取消置顶':'置顶'} ${item.name}`);
        pin.addEventListener('click',async()=>{
          if(busy||loading)return;busy=true;syncControls();
          try{await api.pinCustomerShortcut({id:item.id,expectedUrl:item.url,pinned:!item.pinned});await refresh();get('customerShortcutSearch').focus();}
          catch(error){feedbackMessage(window.QiyeErrorFeedback.describe(error,{fallback:'置顶状态更新未完成',retained:'搜索条件已保留',nextStep:'请重新读取，确认当前状态后再操作'}),'error',[{id:'retry-list',label:'重新读取',run:refresh}]);}
          finally{busy=false;syncControls();get('customerShortcutSearch').focus();}
        });
        const editButton=document.createElement('button');editButton.type='button';editButton.className='text-button';editButton.textContent='编辑站点';
        editButton.addEventListener('click',()=>void edit(item));
        const aliasesButton=document.createElement('button');aliasesButton.type='button';aliasesButton.className='text-button';aliasesButton.textContent='别名';aliasesButton.dataset.customerShortcutAliases=item.id;
        aliasesButton.setAttribute('aria-label',`编辑 ${item.name} 的别名`);aliasesButton.addEventListener('click',()=>editAliases(item));
        row.append(copy,launch,pin,aliasesButton,editButton);list.append(row);
      }
    }catch(error){if(request===sequence&&modal.classList.contains('is-open')){
      items=[];selected=-1;list.replaceChildren();
      feedbackMessage(window.QiyeErrorFeedback.describe(error,{fallback:'客户入口读取失败',retained:'搜索条件已保留',nextStep:'请点击“重试读取”'}),'error',[{id:'retry-list',label:'重试读取',run:refresh}]);
    }}
    finally{if(request===sequence){
      loading=false;list.removeAttribute('aria-busy');syncControls();
      if(restoreSearch&&modal.classList.contains('is-open')&&!feedback.hidden)feedback.focus();
      else if(restoreSearch&&modal.classList.contains('is-open'))get('customerShortcutSearch').focus();
    }}
  }
  function show(input={}) {
    if(modal.getAttribute('aria-busy')==='true')return;
    if(modal.classList.contains('is-open')){get('customerShortcutSearch').focus();return;}
    invalidateEditorLookup();
    sourceToken=input.sourceToken||'';
    get('customerShortcutSearch').value=input.query||'';
    get('customerShortcutAddDetails').open=input.add===true;
    get('customerShortcutName').value=input.name||'';get('customerShortcutUrl').value='';
    get('customerShortcutWorkspace').value=input.workspaceId||activeWorkspaceId();
    formActions.resetBaseline();
    get('customerShortcutActions').hidden=!get('customerShortcutAddDetails').open;
    filter='all';modal.querySelectorAll('[data-customer-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.customerFilter===filter)));
    status('');feedbackMessage();openModal(modal);
    window.QiyeFormDrafts.begin(modal,{kind:'customer',workspaceId:get('customerShortcutWorkspace').value,id:''},{
      read:customerValues,
      apply:value=>{get('customerShortcutName').value=value.name;get('customerShortcutUrl').value=value.url;get('customerShortcutWorkspace').value=value.workspaceId;get('customerShortcutAddDetails').open=true;get('customerShortcutActions').hidden=false;formActions.refresh();},
    });
    void refresh();
    if(input.add)setTimeout(()=>get('customerShortcutUrl').focus(),75);
  }
  get('customerShortcutSearch').addEventListener('input',()=>void refresh());
  modal.querySelectorAll('[data-customer-filter]').forEach(button=>button.addEventListener('click',()=>{
    filter=button.dataset.customerFilter;modal.querySelectorAll('[data-customer-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));void refresh();
  }));
  modal.addEventListener('keydown',event=>{
    if(event.isComposing||loading||busy)return;
    const search=event.target===get('customerShortcutSearch'),inList=get('customerShortcutList').contains(event.target);
    if(!search&&!inList)return;
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();choose(search?(event.key==='ArrowDown'?0:items.length-1):selected+(event.key==='ArrowDown'?1:-1));}
    else if(search&&event.key==='Enter'){event.preventDefault();void open(items[Math.max(0,selected)]);}
  });
  document.addEventListener('click',event=>{if(event.target.closest?.('#manageCustomerShortcuts, #pageCustomerShortcuts'))show();});
  get('customerShortcutForm').addEventListener('submit',async event=>{
    event.preventDefault();if(busy||!formActions.begin())return;busy=true;syncControls();form.inert=true;modal.setAttribute('aria-busy','true');
    let saved=false;
    try{
      const draft=window.QiyeFormDrafts.session(modal);await draft?.ready;
      if(draft?.conflict||draft?.failed)throw new Error('请先处理表单上方的草稿提示，再保存客户入口');
      const result=await api.saveCustomerShortcut({name:get('customerShortcutName').value,url:get('customerShortcutUrl').value,workspaceId:get('customerShortcutWorkspace').value});
      saved=true;
      const draftCleared=await finishSavedFormDraft(modal,'客户入口',()=>status('客户入口已保存，旧草稿已清理。'));
      formActions.saved(draftCleared?'已保存':'客户入口已保存 · 旧草稿待清理');
      status(!draftCleared?'客户入口已保存，旧草稿未清理。无需再次保存，可点击提示中的“重试清理草稿”。':result.existed?'该链接已存在，可点“编辑站点”调整名称。':'已保存，可在上方打开资料或置顶。');
      get('customerShortcutAddDetails').open=false;get('customerShortcutSearch').value='';filter='all';
      modal.querySelectorAll('[data-customer-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.customerFilter===filter)));
      await refresh();
    }catch(error){
      if(saved){formActions.saved('客户入口已保存 · 列表待刷新');status('客户入口已保存，列表暂未刷新。请重新读取入口，无需再次保存。');}
      else{
        const details={fallback:'客户入口保存未完成',retained:'当前输入已保留',nextStep:'请核对链接后点击“重试保存”'};
        formActions.failed(error,details);status(window.QiyeErrorFeedback.describe(error,details));
      }
    }
    finally{
      busy=false;syncControls();get('customerShortcutForm').inert=false;modal.removeAttribute('aria-busy');
      if(saved&&modal.classList.contains('is-open'))get('customerShortcutSearch').focus();
    }
  });
  api?.onShowCustomerShortcuts?.(show);
  api?.onCustomerShortcutOpened?.(snapshot=>{closeModal(modal,false);presentTransientBrowserResult(snapshot);});
  window.QiyeCustomerShortcuts={show,refresh};
})();
