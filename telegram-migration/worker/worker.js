/**
 * Isolated Telegram bot migration runtime.
 * Test-only Worker. Never bind production spreadsheet, Worker, or queues here.
 */
const PREFIX = "7777-";
const TX = {
  ru: {
    askPhone:"Нажмите «Поделиться номером» или напишите свой номер телефона.", share:"📱 Поделиться номером",
    askClientCode:"Напишите ваш код клиента (цифры из адреса, например 0194). Если кода ещё нет, нажмите кнопку.", noCode:"У меня нет кода",
    codeNotFound:"Такого кода нет в списке. Проверьте и напишите ещё раз или нажмите «У меня нет кода».",
    askPhoneForCode:"Код найден. Нажмите «Поделиться номером» или напишите свой номер телефона.",
    phoneMismatch:"Этот номер не подходит к коду. Обратитесь к администратору.",
    askCode:"Этот номер есть в списке клиентов. Для подтверждения напишите ваш код клиента.",
    badCode:"Код не подходит. Попробуйте ещё раз или нажмите /start.",
    askFio:"Напишите ваше имя или фамилию.", badFio:"Напишите имя или фамилию буквами (минимум 2 буквы).",
    linked:c=>"Подключено: "+c+". Я напишу, когда приедут ваши посылки.", fioSaved:"Имя сохранено, спасибо!",
    yourCode:c=>"Ваш код клиента: "+c+"\nАдрес склада придёт следующим сообщением. Вставляйте его в заказ без изменений.",
    videoCap:"Видеоинструкция: как оформить заказ с адресом склада.", noVideo:"Видеоинструкция пока не загружена.",
    m_my:"📦 Мои посылки", m_addr:"📍 Мой код и адрес", m_video:"🎥 Видеоинструкция", m_lang:"🌐 Язык",
    m_trk:"🔍 Найти по треку", trkAsk:"Отправьте трек-код (минимум 6 последних символов).",
    trkBad:"Трек-код: только латинские буквы и цифры, минимум 6 символов.",
    m_sup:"🆘 Позвать администратора", supAsk:"Опишите ваш вопрос одним сообщением (можно фото или голосовое).",
    supSent:n=>"Обращение №"+n+" передано администратору. Ответ придёт сюда.",
    supAdded:"Добавлено к обращению. Ожидайте ответа.", supBusy:n=>"Ваше обращение №"+n+" уже принято, ожидайте.",
    supOn:"Администратор на связи. Пишите сюда. Чтобы закончить, нажмите «Завершить диалог».",
    supEnd:"⏹ Завершить диалог", supClosed:"Диалог завершён. Спасибо!",
    supNoAnswer:"Администраторы сейчас заняты. Напишите позже или попробуйте ещё раз.",
    m_hist:"📄 История", cancel:"↩️ Отмена", cancelled:"Отменено.",
    h7:"7 дней", hM:"Этот месяц", hPM:"Прошлый месяц", hC:"Свои даты",
    hAsk:"За какой период сформировать историю посылок?", hPickCode:"По какому коду?",
    hFrom:"Введите дату начала: ДД.ММ.ГГГГ (например 01.11.2026)", hTo:"Введите дату окончания: ДД.ММ.ГГГГ",
    hBadDate:"Не понял дату. Напишите в виде ДД.ММ.ГГГГ (конец не раньше начала).",
    hTooLong:"Период не больше 12 месяцев.", hLimit:"Лимит: 5 запросов в сутки. Попробуйте завтра.",
    hNone:"За этот период посылок нет.", hDone:"Готово.", none:"Невыданных посылок нет.",
    stopped:"Уведомления отключены. Чтобы включить снова, нажмите /start.",
    notMine:"Такой посылки среди ваших не найдено.", notLinked:"Сначала подключитесь: нажмите /start.",
    help:"Выберите действие в меню, отправьте код клиента цифрами или трек-код посылки.",
    my:"Ваши невыданные посылки:", total:(n,kg,s)=>"Итого: "+n+" посылок, "+fmt(kg,3)+" кг, "+fmt(s,2)+" сом",
    st_out:d=>"✅ выдан "+d, st_in:"⏳ ждёт выдачи"
  },
  ky: {
    askPhone:"«Номерди бөлүшүү» баскычын басыңыз же телефон номериңизди жазыңыз.", share:"📱 Номерди бөлүшүү",
    askClientCode:"Клиент кодуңузду жазыңыз (даректеги сандар, мисалы 0194). Коду жок болсо, баскычты басыңыз.", noCode:"Менин кодум жок",
    codeNotFound:"Мындай код тизмеде жок. Текшерип, кайра жазыңыз же «Менин кодум жок» баскычын басыңыз.",
    askPhoneForCode:"Код табылды. «Номерди бөлүшүү» баскычын басыңыз же телефон номериңизди жазыңыз.",
    phoneMismatch:"Бул номер кодго туура келбейт. Администраторго кайрылыңыз.",
    askCode:"Бул номер клиенттер тизмесинде бар. Ырастоо үчүн клиент кодуңузду жазыңыз.",
    badCode:"Код туура эмес. Дагы аракет кылыңыз же /start басыңыз.",
    askFio:"Атыңызды же фамилияңызды жазыңыз.", badFio:"Атыңызды же фамилияңызды тамгалар менен жазыңыз (кеминде 2 тамга).",
    linked:c=>"Туташтырылды: "+c+". Посылкаңыз келгенде жазам.", fioSaved:"Аты-жөнүңүз сакталды, рахмат!",
    yourCode:c=>"Сиздин клиент кодуңуз: "+c+"\nСкладдын дареги кийинки билдирүүдө келет. Заказга өзгөртпөй салыңыз.",
    videoCap:"Видео көрсөтмө: складдын дареги менен заказды кантип берүү керек.", noVideo:"Видео көрсөтмө азырынча жок.",
    m_my:"📦 Менин посылкаларым", m_addr:"📍 Менин кодум жана дарегим", m_video:"🎥 Видео көрсөтмө", m_lang:"🌐 Тил",
    m_trk:"🔍 Трек боюнча издөө", trkAsk:"Трек-кодду жөнөтүңүз (акыркы 6 белгиден кем эмес).",
    trkBad:"Трек-код: латын тамгалары жана сандар гана, кеминде 6 белги.",
    m_sup:"🆘 Администраторду чакыруу", supAsk:"Суроо-жообуңузду бир билдирүү менен жазыңыз (сүрөт же үн жөнөтсөңүз болот).",
    supSent:n=>"Кайрылуу №"+n+" администраторго жөнөтүлдү. Жооп ушул жерге келет.",
    supAdded:"Кайрылууга кошулду. Жоопту күтүңүз.", supBusy:n=>"Сиздин кайрылууңуз №"+n+" кабыл алынды, күтүңүз.",
    supOn:"Администратор байланышта. Ушул жерге жазыңыз. Бүтүрүү үчүн «Диалогду аягына чыгаруу» баскычын басыңыз.",
    supEnd:"⏹ Диалогду аягына чыгаруу", supClosed:"Диалог аяктады. Рахмат!",
    supNoAnswer:"Администраторлор азыр бош эмес. Кийинчерээк жазыңыз же кайра аракет кылыңыз.",
    m_hist:"📄 Тарых", cancel:"↩️ Жокко чыгаруу", cancelled:"Жокко чыгарылды.",
    h7:"7 күн", hM:"Бул ай", hPM:"Өткөн ай", hC:"Өз даталарым",
    hAsk:"Кайсы мезгил үчүн посылкалардын тарыхын түзөйүн?", hPickCode:"Кайсы код боюнча?",
    hFrom:"Башталыш датасын жазыңыз: КК.АА.ЖЖЖЖ (мисалы 01.11.2026)", hTo:"Аяктоо датасын жазыңыз: КК.АА.ЖЖЖЖ",
    hBadDate:"Датаны түшүнгөн жокмун. КК.АА.ЖЖЖЖ түрүндө жазыңыз (аягы башталыштан эрте болбосун).",
    hTooLong:"Мезгил 12 айдан ашпасын.", hLimit:"Лимит: суткасына 5 суроо. Эртең аракет кылыңыз.",
    hNone:"Бул мезгилде посылка жок.", hDone:"Даяр.", none:"Берилбеген посылкалар жок.",
    stopped:"Эскертмелер өчүрүлдү. Кайра иштетүү үчүн /start басыңыз.",
    notMine:"Мындай посылка сиздин посылкаларыңыздын арасынан табылган жок.", notLinked:"Адегенде туташыңыз: /start басыңыз.",
    help:"Менюдан тандаңыз, клиент кодун сан менен же посылканын трек-кодун жөнөтүңүз.",
    my:"Берилбеген посылкаларыңыз:", total:(n,kg,s)=>"Жалпы: "+n+" посылка, "+fmt(kg,3)+" кг, "+fmt(s,2)+" сом",
    st_out:d=>"✅ берилген "+d, st_in:"⏳ берүүнү күтүүдө"
  }
};

function fmt(n,d=2){return Number(n||0).toFixed(d);}
function norm(s){return String(s||"").toUpperCase().replace(/\s/g,"").replace(/[АВЕКМНОРСТХУ]/g,c=>({"А":"A","В":"B","Е":"E","К":"K","М":"M","Н":"H","О":"O","Р":"P","С":"C","Т":"T","Х":"X","У":"Y"}[c]));}
function clientNum(s){const p=String(s||"").split("-");return p[p.length-1].replace(/\D/g,"");}
function phoneDigits(s){return String(s||"").replace(/\D/g,"");}
function validFio(s){return /^[A-Za-zА-Яа-яЁёӨөҮүҢң][A-Za-zА-Яа-яЁёӨөҮүҢң\s.'’-]+$/.test(s);}
function keyboard(rows,extra={}){return Object.assign({keyboard:rows.map(r=>r.map(x=>typeof x==="string"?{text:x}:x)),resize_keyboard:true},extra);}
function menuKb(lang,admin){const t=TX[lang||"ru"],rows=[[t.m_my,t.m_trk],[t.m_addr,t.m_hist],[t.m_video,t.m_sup],[t.m_lang]];if(admin)rows.push(["⚙️ Админ"]);return keyboard(rows);}
function codeKb(t){return keyboard([[t.noCode]]);}
function phoneKb(t){return keyboard([[{text:t.share,request_contact:true}]]);}

class Store {
  constructor(env){this.url=env.SUPABASE_URL.replace(/\/$/,"");this.key=env.SUPABASE_SERVICE_ROLE_KEY;}
  async request(path,options={}){
    const res=await fetch(this.url+"/rest/v1/"+path,{
      method:options.method||"GET",
      headers:{
        apikey:this.key,Authorization:"Bearer "+this.key,
        "Content-Type":"application/json",
        Prefer:options.prefer||"return=representation"
      },
      body:options.body===undefined?undefined:JSON.stringify(options.body)
    });
    const body=await res.text();
    if(!res.ok)throw new Error("Supabase "+res.status+" "+body.slice(0,300));
    return body?JSON.parse(body):null;
  }
  async rows(table,query=""){return this.request(table+(query?"?"+query:""))||[];}
  async one(table,query){const r=await this.rows(table,query+"&limit=1");return r[0]||null;}
  async upsert(table,row,onConflict){
    return this.request(table+(onConflict?"?on_conflict="+encodeURIComponent(onConflict):""),{
      method:"POST",body:row,prefer:"resolution=merge-duplicates,return=representation"
    });
  }
  async insert(table,row,prefer="return=representation"){
    return this.request(table,{method:"POST",body:row,prefer});
  }
  async patch(table,query,row){return this.request(table+"?"+query,{method:"PATCH",body:row,prefer:"return=representation"});}
  async remove(table,query){return this.request(table+"?"+query,{method:"DELETE",prefer:"return=minimal"});}
  async rpc(name,args={}){return this.request("rpc/"+name,{method:"POST",body:args,prefer:"return=representation"});}
  async setting(key){const r=await this.one("bot_settings","select=setting_value&setting_key=eq."+encodeURIComponent(key));return r?.setting_value||"";}
  async chat(chatId){
    let c=await this.one("bot_chat_sessions","select=*&chat_id=eq."+encodeURIComponent(chatId));
    if(!c){
      await this.upsert("bot_telegram_accounts",{chat_id:String(chatId),connected:true,updated_at:new Date().toISOString()},"chat_id");
      c={chat_id:String(chatId),language:null,step:"",state_json:{},full_name:"",phone:"",is_admin:false,client_codes:[]};
    }
    return {chat_id:String(chatId),lang:c.language||"",step:c.step||"",data:c.state_json||{},fio:c.full_name||"",phone:c.phone||"",admin:!!c.is_admin};
  }
  async putChat(chatId,patch){
    const c=Object.assign(await this.chat(chatId),patch);
    await this.upsert("bot_chat_sessions",{
      chat_id:String(chatId),language:c.lang||null,step:c.step||"",state_json:c.data||{},
      full_name:c.fio||"",phone:c.phone||"",is_admin:!!c.admin,updated_at:new Date().toISOString()
    },"chat_id");
    return c;
  }
  async codes(chatId){
    const r=await this.rows("bot_client_telegram_links","select=client_code&chat_id=eq."+encodeURIComponent(chatId));
    return r.map(x=>x.client_code);
  }
  async clientsByPhone(phone){
    const suffix=phoneDigits(phone).slice(-9);
    if(suffix.length<7)return [];
    const all=await this.rows("bot_clients","select=client_code,full_name,phone");
    return all.filter(c=>phoneDigits(c.phone).slice(-9)===suffix);
  }
  async client(code){
    return this.one("bot_clients","select=*&client_code=eq."+encodeURIComponent(code));
  }
  async link(code,chatId,from){
    await this.upsert("bot_telegram_accounts",{
      chat_id:String(chatId),connected:true,display_name:from?.first_name||from?.username||"",updated_at:new Date().toISOString()
    },"chat_id");
    await this.upsert("bot_client_telegram_links",{
      client_code:String(code),chat_id:String(chatId),linked_at:new Date().toISOString()
    },"client_code,chat_id");
    const codes=await this.codes(chatId);
    await this.upsert("bot_chat_sessions",{chat_id:String(chatId),client_codes:codes},"chat_id");
  }
  async setClient(code,patch){await this.patch("bot_clients","client_code=eq."+encodeURIComponent(code),patch);}
  async unlinkChat(chatId){await this.remove("bot_client_telegram_links","chat_id=eq."+encodeURIComponent(chatId));}
  async register(chatId,fio,phone,from){
    const codes=await this.rpc("bot_next_client_code");
    const code=String(codes).replace(/^"|"$/g,"");
    await this.insert("bot_clients",{client_code:code,full_name:fio,phone:phone,created_at:new Date().toISOString()});
    await this.link(code,chatId,from);
    return code;
  }
  async parcelsFor(code){
    return this.rows("bot_parcels","select=*&client_code=eq."+encodeURIComponent(code)+"&issued=eq.false&order=received_at.asc");
  }
  async findTrack(codes,suffix){
    const all=[];
    for(const code of codes){
      const rows=await this.rows("bot_parcels","select=*&client_code=eq."+encodeURIComponent(code)+"&issued=eq.false");
      rows.filter(p=>norm(p.tracking_code).endsWith(suffix)).forEach(p=>all.push(p));
    }
    return all.slice(0,10);
  }
}

async function telegram(env,method,payload){
  const r=await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/"+method,{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)
  });
  const data=await r.json();
  if(!r.ok||!data.ok)throw new Error("Telegram API "+(data.error_code||r.status)+": "+(data.description||"request failed"));
  return data.result;
}
async function send(env,chat,text,markup,extra={}){
  return telegram(env,"sendMessage",Object.assign({chat_id:chat,text,reply_markup:markup||{remove_keyboard:true}},extra));
}
async function sendCodeAddress(env,db,chat,code,lang,admin){
  const t=TX[lang],address=(await db.setting("warehouse_address"))||"广东省佛山市南海区里水镇和顺鹤峰1号仓315库 米B7777-{КОД}\n收货人 米先生\n13250150777";
  await send(env,chat,t.yourCode(PREFIX+code),menuKb(lang,admin));
  const video=await db.setting("video_file_id");
  if(video)await telegram(env,"sendVideo",{chat_id:chat,video,caption:t.videoCap});
  await send(env,chat,address.replace(/\{КОД\}/g,code));
}
async function processMessage(env,db,m){
  if(!m?.chat?.id)return;
  const chat=String(m.chat.id),txt=String(m.text||"").trim();
  let c=await db.chat(chat);
  let lang=c.lang||"ru",t=TX[lang];
  const reply=(s,k)=>send(env,chat,s,k||menuKb(lang,c.admin));
  const contact=m.contact||null;
  const shared=!!(contact&&m.from&&contact.user_id===m.from.id);
  const phone=phoneDigits(contact?contact.phone_number:txt);
  const validPhone=!!contact||/^[+\d][\d\s()+-]{7,}$/.test(txt);
  const mine=await db.codes(chat);

  if(/^\/stop/i.test(txt)){
    await db.unlinkChat(chat);
    await db.patch("bot_telegram_accounts","chat_id=eq."+encodeURIComponent(chat),{connected:false,status:"stopped",updated_at:new Date().toISOString()});
    return reply(t.stopped,{remove_keyboard:true});
  }
  if(/^\/(lang)\b/i.test(txt)||txt===TX.ru.m_lang||txt===TX.ky.m_lang){
    await db.putChat(chat,{step:"lang"});
    return reply("Выберите язык / Тилди тандаңыз",keyboard([["Русский","Кыргызча"]]));
  }
  if(/^\/start/i.test(txt)){
    if(!c.lang){await db.putChat(chat,{step:"lang"});return reply("Выберите язык / Тилди тандаңыз",keyboard([["Русский","Кыргызча"]]));}
    if(mine.length){await db.putChat(chat,{step:""});return reply(t.linked(mine.map(x=>PREFIX+x).join(", ")));}
    await db.putChat(chat,{step:"code",data:{}});
    return reply(t.askClientCode,codeKb(t));
  }
  if(c.step==="lang"){
    const selected=txt==="Кыргызча"?"ky":txt==="Русский"?"ru":"";
    if(!selected)return reply("Выберите язык / Тилди тандаңыз",keyboard([["Русский","Кыргызча"]]));
    lang=selected;t=TX[lang];
    if(mine.length){await db.putChat(chat,{lang,step:""});return reply(t.linked(mine.map(x=>PREFIX+x).join(", ")));}
    await db.putChat(chat,{lang,step:"code",data:{}});
    return send(env,chat,t.askClientCode,codeKb(t));
  }
  if(!c.lang){await db.putChat(chat,{step:"lang"});return reply("Выберите язык / Тилди тандаңыз",keyboard([["Русский","Кыргызча"]]));}
  c=await db.chat(chat);lang=c.lang||"ru";t=TX[lang];

  if(c.step==="code"){
    if(txt===t.noCode){await db.putChat(chat,{step:"phone",data:{}});return reply(t.askPhone,phoneKb(t));}
    const code=txt.replace(/\s/g,"").replace(/^7777-?/,"");
    if(!/^\d{1,6}$/.test(code)||!(await db.client(code)))return reply(t.codeNotFound,codeKb(t));
    await db.putChat(chat,{step:"code_phone",data:{code,tries:0}});
    return reply(t.askPhoneForCode,phoneKb(t));
  }
  if(c.step==="code_phone"){
    if(!validPhone)return reply(t.askPhoneForCode,phoneKb(t));
    if(contact&&!shared)return reply(t.askPhoneForCode,phoneKb(t));
    const code=c.data.code,client=await db.client(code),expected=phoneDigits(client?.phone);
    if(expected&&expected.slice(-9)!==phone.slice(-9)){
      const tries=(c.data.tries||0)+1;
      if(tries>=3){await db.putChat(chat,{step:"code",data:{}});return reply(t.phoneMismatch,codeKb(t));}
      await db.putChat(chat,{data:Object.assign({},c.data,{tries})});
      return reply(t.phoneMismatch,phoneKb(t));
    }
    if(client?.phone){
      await db.link(code,chat,m.from);
      await db.putChat(chat,{phone,step:"",data:{}});
      if(!client.full_name){await db.putChat(chat,{step:"fio_old",data:{codes:[code]}});return reply(t.linked(PREFIX+code)+"\n"+t.askFio,{remove_keyboard:true});}
      return reply(t.linked(PREFIX+code));
    }
    await db.putChat(chat,{step:"code_fio",data:{code,phone}});
    return reply(t.askFio,{remove_keyboard:true});
  }
  if(c.step==="code_fio"){
    const fio=txt.replace(/\s+/g," ");
    if(!validFio(fio))return reply(t.badFio,{remove_keyboard:true});
    await db.setClient(c.data.code,{phone:c.data.phone,full_name:fio});
    await db.link(c.data.code,chat,m.from);
    await db.putChat(chat,{phone:c.data.phone,fio,step:"",data:{}});
    return reply(t.linked(PREFIX+c.data.code));
  }
  if(c.step==="phone"&&validPhone){
    if(contact&&!shared)return reply(t.askPhone,phoneKb(t));
    const matches=await db.clientsByPhone(phone);
    if(matches.length&&!shared){
      await db.putChat(chat,{step:"verify",data:{phone,codes:matches.map(x=>x.client_code),tries:0}});
      return reply(t.askCode,{remove_keyboard:true});
    }
    if(matches.length){
      for(const x of matches)await db.link(x.client_code,chat,m.from);
      await db.putChat(chat,{phone,step:"",data:{}});
      const missing=matches.filter(x=>!x.full_name).map(x=>x.client_code);
      if(missing.length){await db.putChat(chat,{step:"fio_old",data:{codes:missing}});return reply(t.linked(matches.map(x=>PREFIX+x.client_code).join(", "))+"\n"+t.askFio,{remove_keyboard:true});}
      return reply(t.linked(matches.map(x=>PREFIX+x.client_code).join(", ")));
    }
    await db.putChat(chat,{step:"fio_new",data:{phone}});
    return reply(t.askFio,{remove_keyboard:true});
  }
  if(c.step==="verify"){
    const code=txt.replace(/\s/g,"").replace(/^7777-?/,"").replace(/^0+(?=\d)/,"");
    const matched=(c.data.codes||[]).some(x=>String(x).replace(/^0+(?=\d)/,"")===code);
    if(matched){
      for(const x of c.data.codes)await db.link(x,chat,m.from);
      await db.putChat(chat,{phone:c.data.phone,step:"",data:{}});
      return reply(t.linked(c.data.codes.map(x=>PREFIX+x).join(", ")));
    }
    const tries=(c.data.tries||0)+1;
    if(tries>=3){await db.putChat(chat,{step:"phone",data:{}});return reply(t.askPhone,phoneKb(t));}
    await db.putChat(chat,{data:Object.assign({},c.data,{tries})});
    return reply(t.badCode,{remove_keyboard:true});
  }
  if(c.step==="fio_new"||c.step==="fio_old"){
    const fio=txt.replace(/\s+/g," ");
    if(!validFio(fio))return reply(t.badFio,{remove_keyboard:true});
    if(c.step==="fio_new"){
      const code=await db.register(chat,fio,c.data.phone||c.phone,m.from);
      await db.putChat(chat,{fio,step:"",data:{}});
      return sendCodeAddress(env,db,chat,code,lang,c.admin);
    }
    for(const code of (c.data.codes||[]))await db.setClient(code,{full_name:fio});
    await db.putChat(chat,{fio,step:"",data:{}});
    return reply(t.fioSaved);
  }
  if(/^\/name/i.test(txt)){
    await db.putChat(chat,{step:"fio_old",data:{codes:mine}});
    return reply(t.askFio,{remove_keyboard:true});
  }
  if(c.step==="phone")return reply(t.askPhone,phoneKb(t));
  if(c.step==="trk"){
    await db.putChat(chat,{step:"",data:{}});
    if(txt===t.cancel)return reply(t.cancelled);
    const q=norm(txt);
    if(q.length<6||!/^[A-Z0-9]+$/.test(q))return reply(t.trkBad);
    const found=await db.findTrack(mine,q);
    if(!found.length)return reply(t.notMine);
    return reply(found.slice(0,5).map(p=>p.tracking_code+"\n"+fmt(p.weight_kg,3)+" кг · "+fmt(p.amount,2)+" сом\n"+t.st_in).join("\n\n"));
  }
  if(txt===t.m_trk){
    if(!mine.length)return reply(t.notLinked,{remove_keyboard:true});
    await db.putChat(chat,{step:"trk",data:{}});
    return reply(t.trkAsk,keyboard([[t.cancel]]));
  }
  if(txt===t.m_my||/^\/my/i.test(txt)){
    if(!mine.length)return reply(t.notLinked,{remove_keyboard:true});
    const blocks=[];
    for(const code of mine){
      const parcels=await db.parcelsFor(code);let kg=0,sum=0;
      const lines=parcels.slice(0,25).map(p=>{kg+=Number(p.weight_kg||0);sum+=Number(p.amount||0);return p.tracking_code+" · "+fmt(p.weight_kg,3)+" кг · "+fmt(p.amount,2)+" сом";});
      blocks.push("Клиент "+PREFIX+code+"\n"+(lines.length?t.my+"\n"+lines.join("\n")+"\n"+t.total(parcels.length,kg,sum):t.none));
    }
    return reply(blocks.join("\n\n").slice(0,3900),menuKb(lang,c.admin));
  }
  if(txt===t.m_addr||/^\/address/i.test(txt)){
    if(!mine.length)return reply(t.notLinked,{remove_keyboard:true});
    const address=(await db.setting("warehouse_address"))||"广东省佛山市南海区里水镇和顺鹤峰1号仓315库 米B7777-{КОД}\n收货人 米先生\n13250150777";
    for(const code of mine){await send(env,chat,"Клиент "+PREFIX+code);await send(env,chat,address.replace(/\{КОД\}/g,code));}
    return;
  }
  if(txt===t.m_video){
    const video=await db.setting("video_file_id");
    return video?telegram(env,"sendVideo",{chat_id:chat,video,caption:t.videoCap}):reply(t.noVideo);
  }
  if(txt===t.m_hist||/^\/history/i.test(txt)){
    return reply("Раздел истории будет перенесён следующим этапом. / Раздел тарыхы кийинки этапта көчүрүлөт.");
  }
  if(txt===t.m_sup||/^\/call\b/i.test(txt)){
    return reply("Поддержка переносится следующим этапом. / Колдоо кийинки этапта көчүрүлөт.");
  }
  if(/^\d{1,6}$/.test(txt.replace(/\s/g,"").replace(/^7777-?/,""))){
    const code=txt.replace(/\s/g,"").replace(/^7777-?/,""),client=await db.client(code);
    if(!client)return reply(t.badCode);
    if(mine.includes(code))return reply("✔ "+t.linked(PREFIX+code));
    await db.putChat(chat,{step:"code_phone",data:{code,tries:0}});
    return reply(t.askPhoneForCode,phoneKb(t));
  }
  const q=norm(txt);
  if(q.length>=6&&/^[A-Z0-9]+$/.test(q)){
    const found=await db.findTrack(mine,q);
    if(!found.length)return reply(t.notMine);
    return reply(found.slice(0,5).map(p=>p.tracking_code+"\n"+fmt(p.weight_kg,3)+" кг · "+fmt(p.amount,2)+" сом\n"+t.st_in).join("\n\n"));
  }
  return reply(t.help);
}

async function handleUpdate(env,update){
  if(!update?.update_id)return;
  const db=new Store(env);
  const dedupe=await db.insert("bot_update_deduplication",{update_id:update.update_id},"resolution=ignore-duplicates,return=representation");
  // Unique-key conflict is ignored by PostgREST; an empty array means this update was already claimed.
  if(!Array.isArray(dedupe)||dedupe.length===0)return;
  if(update.message)await processMessage(env,db,update.message);
}
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(request.method==="GET"&&url.pathname==="/health")return Response.json({ok:true,service:"cargo-telegram-migration-test",time:new Date().toISOString()});
    if(request.method!=="POST"||url.pathname!=="/webhook")return new Response("Not found",{status:404});
    const supplied=request.headers.get("X-Telegram-Bot-Api-Secret-Token")||"";
    if(!env.WEBHOOK_SECRET||supplied!==env.WEBHOOK_SECRET)return new Response("Unauthorized",{status:401});
    if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY||!env.TELEGRAM_BOT_TOKEN)return new Response("Worker secrets are not configured",{status:503});
    let update;
    try{update=await request.json();}catch{return new Response("Bad JSON",{status:400});}
    try {
      await handleUpdate(env,update);
      return Response.json({ok:true});
    } catch(err) {
      console.error(JSON.stringify({event:"telegram_update_failed",update_id:update?.update_id,error:String(err).slice(0,300)}));
      return new Response("Temporary processing failure",{status:500});
    }
  }
};
