/**
 * Test milestone: client, history, support, admin, queue, notifications, reminders.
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
    issued:(n,sum,debt)=>"Выдано: "+n+" посылок на "+fmt(sum,2)+" сом. Спасибо!"+(debt>0?"\nВ долг: "+fmt(debt,2)+" сом.":""),
    m_hist:"📄 История", cancel:"↩️ Отмена", back:"⬅️ Назад", cancelled:"Отменено.",
    h7:"7 дней",hM:"Этот месяц",hPM:"Прошлый месяц",hC:"Свои даты",hAsk:"За какой период сформировать историю посылок?",hPickCode:"По какому коду?",hFrom:"Введите дату начала: ДД.ММ.ГГГГ (например 01.11.2026)",hTo:"Введите дату окончания: ДД.ММ.ГГГГ",hBadDate:"Не понял дату. Напишите в виде ДД.ММ.ГГГГ (конец не раньше начала).",hTooLong:"Период не больше 12 месяцев.",hLimit:"Лимит: 5 запросов в сутки. Попробуйте завтра.",hNone:"За этот период посылок нет.",hDone:"Готово.",hCap:(a,b)=>"История посылок: "+a+" — "+b,
    histTitle:"История посылок",histClient:"Клиент",histPeriod:"Период",histGenerated:"Сформировано",fio:"Имя",histCols:{no:"№",date:"Дата",batch:"Партия",track:"Трек",weight:"Вес, кг",amount:"Сумма, сом",status:"Статус"},histWaiting:"ждёт выдачи",histIssued:"выдан",histDebt:"в долг",histTotals:{count:"Посылок за период",weight:"Общий вес, кг",sum:"Сумма за период, сом",left:"Не выдано, сом",debt:"Долг по всем партиям, сом"},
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
    issued:(n,sum,debt)=>"Берилди: "+n+" посылка, "+fmt(sum,2)+" сом. Рахмат!"+(debt>0?"\nКарызга: "+fmt(debt,2)+" сом.":""),
    m_hist:"📄 Тарых", cancel:"↩️ Жокко чыгаруу", back:"⬅️ Артка", cancelled:"Жокко чыгарылды.",
    h7:"7 күн",hM:"Бул ай",hPM:"Өткөн ай",hC:"Өз даталарым",hAsk:"Кайсы мезгил үчүн посылкалардын тарыхын түзөйүн?",hPickCode:"Кайсы код боюнча?",hFrom:"Башталыш датасын жазыңыз: КК.АА.ЖЖЖЖ (мисалы 01.11.2026)",hTo:"Аяктоо датасын жазыңыз: КК.АА.ЖЖЖЖ",hBadDate:"Датаны түшүнгөн жокмун. КК.АА.ЖЖЖЖ түрүндө жазыңыз (аягы башталыштан эрте болбосун).",hTooLong:"Мезгил 12 айдан ашпасын.",hLimit:"Лимит: суткасына 5 суроо. Эртең аракет кылыңыз.",hNone:"Бул мезгилде посылка жок.",hDone:"Даяр.",hCap:(a,b)=>"Посылкалар тарыхы: "+a+" — "+b,
    histTitle:"Посылкалар тарыхы",histClient:"Кардар",histPeriod:"Мезгил",histGenerated:"Түзүлгөн күнү",fio:"Аты",histCols:{no:"№",date:"Датасы",batch:"Партия",track:"Трек",weight:"Салмагы, кг",amount:"Суммасы, сом",status:"Абалы"},histWaiting:"берүүнү күтүүдө",histIssued:"берилди",histDebt:"карызга",histTotals:{count:"Мезгилдеги посылка",weight:"Жалпы салмак, кг",sum:"Мезгил боюнча сумма, сом",left:"Берилбеген, сом",debt:"Бардык партиялар боюнча карыз, сом"},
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

function supabaseServiceRoleKey(env){
  const url=String(env.SUPABASE_URL||"");
  return url.includes("ipyxvsqhktjpozyqkmwp.supabase.co")?env.FRANKFURT_SUPABASE_SERVICE_ROLE_KEY:env.SUPABASE_SERVICE_ROLE_KEY;
}

class Store {
  constructor(env){this.url=env.SUPABASE_URL.replace(/\/$/,"");this.key=supabaseServiceRoleKey(env);}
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
  async supportTicket(ticketNo){return this.one("bot_support_tickets","select=*&ticket_no=eq."+encodeURIComponent(ticketNo));}
  async openSupport(){return this.rows("bot_support_tickets","select=*&status=eq.open&order=created_at.asc");}
  async assignedSupport(chatId){return this.one("bot_support_tickets","select=*&assigned_admin=eq."+encodeURIComponent(chatId)+"&status=eq.working");}
  async clientSupport(chatId){return this.one("bot_support_tickets","select=*&source_payload->>client_chat_id=eq."+encodeURIComponent(chatId)+"&status=in.(open,working)");}
  async createSupport(chatId,info,messageId,preview){
    const no=await this.rpc("bot_next_support_ticket");
    const ticketNo=String(no).replace(/^"|"$/g,"");
    const payload={client_chat_id:String(chatId),client_message_ids:[messageId],last_activity_at:new Date().toISOString(),preview:String(preview||"").slice(0,200)};
    const row={ticket_no:ticketNo,created_at:new Date().toISOString(),client_code:info.code||null,client_name_snapshot:info.name||null,assigned_admin:null,status:"open",source_payload:payload};
    await this.insert("bot_support_tickets",row);
    return row;
  }
  async updateSupport(ticketNo,patch){return this.patch("bot_support_tickets","ticket_no=eq."+encodeURIComponent(ticketNo),patch);}
  async addAction(actorType,actorId,action,entityType,entityId,details={}){
    await this.insert("bot_action_log",{actor_type:actorType,actor_id:String(actorId||""),action,entity_type:entityType,entity_id:String(entityId||""),details,created_at:new Date().toISOString()},"return=minimal");
  }
  async staffByHash(hash){return this.one("bot_staff","select=*&credential_hash=eq."+encodeURIComponent(hash)+"&active=eq.true");}
  async allStaff(){return this.rows("bot_staff","select=staff_id,display_name,role,active&active=eq.true");}
  async allClients(){return this.rows("bot_clients","select=client_code,full_name,phone");}
  async allParcelsFor(code){return this.rows("bot_parcels","select=*&client_code=eq."+encodeURIComponent(code)+"&order=received_at.asc");}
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
    if(phoneDigits(phone).length<7)return [];
    return (await this.rpc("bot_find_clients_by_phone",{p_phone:String(phone)}))||[];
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
  await send(env,chat,address.replace(/\{КОД\}/g,code),menuKb(lang,admin));
}

function safeEqual(a,b){
  const x=new TextEncoder().encode(String(a||"")),y=new TextEncoder().encode(String(b||""));
  if(x.length!==y.length)return false;
  let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
  return diff===0;
}
async function sha256(value){
  const bytes=new TextEncoder().encode(String(value));
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return "sha256:"+Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");
}
async function authenticateAdmin(db,chat,key){
  const staff=await db.staffByHash(await sha256(key));
  if(!staff)return null;
  const role=String(staff.role||"").toLowerCase();
  const isAdmin=role==="admin"||role==="administrator"||role==="owner"||role==="владелец"||role.startsWith("админ");
  if(!isAdmin)return null;
  const current=await db.chat(chat);
  await db.putChat(chat,{admin:true,lang:current.lang||"ru",fio:staff.display_name||"",step:"",data:{}});
  await db.addAction("staff",staff.staff_id,"telegram_admin_login","chat",chat,{role:staff.role||""});
  return staff;
}
function adminKb(){return keyboard([["📢 Новость","✉️ Клиенту"],["💬 Чат с клиентом","💬 Обращения"],["🔍 Найти посылку","📊 Статистика"],["🙋 Запросить ФИО","🎥 Загрузить видео"],["⬅️ Назад"]]);}
function parseHistoryDate(value,end=false){
  const v=String(value||"").trim();
  let m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/),y,mo,d;
  if(m){y=+m[1];mo=+m[2];d=+m[3];}
  else {m=v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);if(!m)return null;d=+m[1];mo=+m[2];y=+m[3];}
  const date=new Date(Date.UTC(y,mo-1,d,end?23:0,end?59:0,end?59:0,end?999:0)-6*3600000);
  const check=new Date(date.getTime()+6*3600000);
  if(check.getUTCFullYear()!==y||check.getUTCMonth()!==mo-1||check.getUTCDate()!==d)return null;
  return date;
}
function dmy(date){return new Intl.DateTimeFormat("ru-RU",{timeZone:"Asia/Bishkek",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(date));}
function historyPeriod(kind){
  const now=new Date(), parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bishkek",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value])), y=+p.year,m=+p.month,d=+p.day;
  const local=(year,month,day,h=0,minute=0,second=0,millisecond=0)=>new Date(Date.UTC(year,month-1,day,h,minute,second,millisecond)-6*3600000);
  if(kind==="7d")return [local(y,m,d-6),local(y,m,d,23,59,59,999)];
  if(kind==="m")return [local(y,m,1),local(y,m,d,23,59,59)];
  return [local(y,m-1,1),local(y,m,0,23,59,59,999)];
}
function htmlEscape(value){
  return String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function historyHtml(code,client,from,to,selected,lang,t,totals){
  const rows=selected.map((p,i)=>{
    const status=p.issued?(p.status==="долг"||p.status==="debt"?t.histDebt:t.histIssued):t.histWaiting;
    return "<tr>"+
      "<td class=\"center\">"+(i+1)+"</td>"+
      "<td>"+htmlEscape(dmy(p.received_at))+"</td>"+
      "<td>"+htmlEscape(p.batch_name||"")+"</td>"+
      "<td class=\"track\">"+htmlEscape(p.tracking_code||"")+"</td>"+
      "<td class=\"num\">"+fmt(p.weight_kg,3)+"</td>"+
      "<td class=\"num\">"+fmt(p.amount,2)+"</td>"+
      "<td>"+htmlEscape(status)+"</td></tr>";
  }).join("");
  const totalRows=[
    [t.histTotals.count,String(selected.length),false],
    [t.histTotals.weight,fmt(totals.weight,3),false],
    [t.histTotals.sum,fmt(totals.sum,2),true],
    [t.histTotals.left,fmt(totals.left,2),false]
  ];
  if(totals.debt>0)totalRows.push([t.histTotals.debt,fmt(totals.debt,2),true]);
  const sums=totalRows.map(r=>"<tr><td>"+htmlEscape(r[0])+"</td><td class=\"num\""+(r[2]?" style=\"font-weight:700\"":"")+">"+htmlEscape(r[1])+"</td></tr>").join("");
  const name=client?.full_name?("<div class=\"meta\">"+htmlEscape(t.fio||"Имя")+": "+htmlEscape(client.full_name)+"</div>"):"";
  const title=t.histTitle||"История посылок";
  return "<!doctype html><html lang=\""+(lang==="ky"?"ky":"ru")+"\"><head><meta charset=\"utf-8\"><style>"+
    "@page{size:A4;margin:14mm 11mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#202124;font-size:9pt}"+
    "h1{font-size:18pt;margin:0 0 12px} .meta{margin:4px 0}.period{margin:4px 0 16px;color:#444}"+
    "table{border-collapse:collapse;width:100%}thead{display:table-header-group}tr{page-break-inside:avoid}"+
    "th,td{border:1px solid #9aa0a6;padding:5px 4px;vertical-align:top}th{background:#eee;text-align:left;font-weight:700}"+
    "td.center{text-align:center}td.num{text-align:right;white-space:nowrap}td.track{overflow-wrap:anywhere}"+
    ".totals{width:68%;margin-top:16px}.totals td:first-child{width:70%}.totals td{border:0;border-bottom:1px solid #ddd;padding:5px 3px}"+
    "</style></head><body><h1>"+htmlEscape(title)+"</h1>"+
    "<div class=\"meta\">"+htmlEscape(t.histClient||"Клиент")+": <b>"+htmlEscape(PREFIX+code)+"</b></div>"+name+
    "<div class=\"period\">"+htmlEscape(t.histPeriod||"Период")+": "+htmlEscape(dmy(from))+" — "+htmlEscape(dmy(to))+
    "<br>"+htmlEscape(t.histGenerated||"Сформировано")+": "+htmlEscape(dmy(new Date()))+"</div>"+
    "<table><thead><tr>"+[t.histCols.no,t.histCols.date,t.histCols.batch,t.histCols.track,t.histCols.weight,t.histCols.amount,t.histCols.status]
      .map(x=>"<th>"+htmlEscape(x)+"</th>").join("")+"</tr></thead><tbody>"+rows+"</tbody></table>"+
    "<table class=\"totals\"><tbody>"+sums+"</tbody></table></body></html>";
}
async function renderHistoryPdf(env,html){
  if(!env.BROWSER||typeof env.BROWSER.quickAction!=="function")throw new Error("Cloudflare Browser binding is not configured");
  const response=await env.BROWSER.quickAction("pdf",{
    html,
    pdfOptions:{format:"a4",printBackground:true,margin:{top:"14mm",right:"11mm",bottom:"14mm",left:"11mm"}}
  });
  if(!response||!response.ok)throw new Error("Browser PDF rendering failed: "+(response?.status||"no response"));
  const blob=await response.blob();
  const magic=new Uint8Array(await blob.slice(0,5).arrayBuffer());
  if(blob.size<5||String.fromCharCode(...magic)!=="%PDF-")throw new Error("Browser returned an invalid PDF");
  return blob;
}
async function sendPdf(env,chat,filename,pdf,caption){
  const form=new FormData();
  form.set("chat_id",String(chat));
  form.set("caption",caption);
  form.set("document",pdf,filename);
  const response=await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendDocument",{method:"POST",body:form});
  const data=await response.json();
  if(!response.ok||!data.ok)throw new Error("Telegram sendDocument: "+(data.description||response.status));
  return data.result;
}
async function historyRun(env,db,chat,code,from,to,lang,t){
  if(to-from>366*86400000)return send(env,chat,t.hTooLong);
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bishkek"}).format(new Date());
  const all=await db.allParcelsFor(code);
  const selected=all.filter(p=>p.received_at&&new Date(p.received_at)>=from&&new Date(p.received_at)<=to)
    .sort((a,b)=>new Date(a.received_at)-new Date(b.received_at));
  if(!selected.length)return send(env,chat,t.hNone);
  const debt=all.filter(p=>p.status==="долг"||p.status==="debt").reduce((n,p)=>n+Number(p.amount||0),0);
  const totals={
    weight:selected.reduce((n,p)=>n+Number(p.weight_kg||0),0),
    sum:selected.reduce((n,p)=>n+Number(p.amount||0),0),
    left:selected.filter(p=>!p.issued).reduce((n,p)=>n+Number(p.amount||0),0),
    debt
  };
  const client=await db.client(code);
  const html=historyHtml(code,client,from,to,selected,lang,t,totals);
  const pdf=await renderHistoryPdf(env,html);
  const allowed=await db.rpc("bot_take_history_slot",{p_chat_id:String(chat),p_day:today});
  if(allowed!==true)return send(env,chat,t.hLimit);
  await sendPdf(env,chat,"history_"+PREFIX+code+".pdf",pdf,t.hCap(dmy(from),dmy(to)));
  return send(env,chat,t.hDone);
}
async function historyStep(env,db,c,chat,txt,mine,t,lang){
  const data=c.data||{};
  if(txt===t.cancel){await db.putChat(chat,{step:"",data:{}});return send(env,chat,t.cancelled);}
  if(c.step==="h_code"){
    const code=mine.find(x=>clientNum(x)===clientNum(txt.replace(/^7777-?/,"")));
    if(!code)return send(env,chat,t.hPickCode,keyboard(mine.map(x=>[PREFIX+x]).concat([[t.cancel]])));
    await db.putChat(chat,{step:"h_per",data:{code}});
    return send(env,chat,t.hAsk,keyboard([[t.h7,t.hM],[t.hPM,t.hC],[t.cancel]]));
  }
  if(c.step==="h_per"){
    if(txt===t.hC){await db.putChat(chat,{step:"h_from",data});return send(env,chat,t.hFrom,keyboard([[t.cancel]]));}
    const kind=txt===t.h7?"7d":txt===t.hM?"m":txt===t.hPM?"pm":"";
    if(!kind)return send(env,chat,t.hAsk,keyboard([[t.h7,t.hM],[t.hPM,t.hC],[t.cancel]]));
    await db.putChat(chat,{step:"",data:{}});
    const [a,b]=historyPeriod(kind);
    return historyRun(env,db,chat,data.code,a,b,lang,t);
  }
  if(c.step==="h_from"){
    const from=parseHistoryDate(txt,false);
    if(!from)return send(env,chat,t.hBadDate,keyboard([[t.cancel]]));
    await db.putChat(chat,{step:"h_to",data:{code:data.code,from:from.getTime()}});
    return send(env,chat,t.hTo,keyboard([[t.cancel]]));
  }
  const from=new Date(Number(data.from)),to=parseHistoryDate(txt,true);
  if(!to||to<from)return send(env,chat,t.hBadDate,keyboard([[t.cancel]]));
  await db.putChat(chat,{step:"",data:{}});
  return historyRun(env,db,chat,data.code,from,to,lang,t);
}
async function supportLog(db,ticket,action,actor,details={}){
  await db.addAction(actor?.type||"system",actor?.id||"",action,"support_ticket",ticket.ticket_no,details);
}
async function supportAdmins(db){return (await db.rows("bot_chat_sessions","select=chat_id&is_admin=eq.true")).map(x=>String(x.chat_id));}
async function supportClose(env,db,ticket,reason,clientKey="supClosed"){
  const changed=await db.patch("bot_support_tickets","ticket_no=eq."+encodeURIComponent(ticket.ticket_no)+"&status=eq."+encodeURIComponent(ticket.status),{status:"closed",closed_at:new Date().toISOString(),source_payload:Object.assign({},ticket.source_payload||{},{close_reason:reason})});
  if(!changed?.length)return false;
  const chat=String(ticket.source_payload?.client_chat_id||"");
  const client=await db.chat(chat),lang=client.lang||"ru";
  await send(env,chat,TX[lang][clientKey],menuKb(lang,client.admin));
  if(ticket.assigned_admin)await send(env,ticket.assigned_admin,"Диалог №"+ticket.ticket_no+" завершён.",adminKb());
  await supportLog(db,ticket,"support_closed",{type:"admin",id:ticket.assigned_admin||"system"},{reason});
  return true;
}
async function supportRoute(env,db,m,c,chat,txt,lang){
  const t=TX[lang],now=Date.now();
  // Preserve the original Apps Script support state machine:
  // open ticket -> collect up to 20 messages -> admin takes it -> live two-way chat -> either side closes.
  const take=txt.match(/^\/take_(\d+)/i);
  if(take&&c.admin){
    // Match original GAS order: an administrator's active dialog is checked before ticket status.
    const active=await db.assignedSupport(chat);
    if(active){
      await send(env,chat,"Сначала завершите диалог №"+active.ticket_no+" (кнопка «⏹ Завершить диалог»).",keyboard([["⏹ Завершить диалог"]],{is_persistent:true}));
      return true;
    }
    const ticket=await db.supportTicket(take[1]);
    if(!ticket||ticket.status==="closed"){
      await send(env,chat,"Обращение №"+take[1]+" уже закрыто.",menuKb(lang,true));
      return true;
    }
    if(ticket.status!=="open"){
      await send(env,chat,"Обращение №"+take[1]+" уже принял другой администратор.",menuKb(lang,true));
      return true;
    }
    const claimed=await db.patch("bot_support_tickets","ticket_no=eq."+encodeURIComponent(ticket.ticket_no)+"&status=eq.open",{
      status:"working",assigned_admin:chat,
      source_payload:Object.assign({},ticket.source_payload||{},{last_activity_at:new Date(now).toISOString()})
    });
    if(!claimed?.length){await send(env,chat,"Обращение №"+take[1]+" уже принял другой администратор.",adminKb());return true;}
    const tk=claimed[0],payload=tk.source_payload||{},clientChat=String(payload.client_chat_id||"");
    await send(env,chat,"Вы на связи с клиентом "+(tk.client_code||"не привязан")+(tk.client_name_snapshot?" · "+tk.client_name_snapshot:"")+" (№"+tk.ticket_no+"). Пишите ответ: он уйдёт клиенту.",keyboard([["⏹ Завершить диалог"]],{is_persistent:true}));
    for(const id of (payload.client_message_ids||[]))await telegram(env,"copyMessage",{chat_id:chat,from_chat_id:clientChat,message_id:id});
    const cl=await db.chat(clientChat),ct=TX[cl.lang||"ru"];
    await send(env,clientChat,ct.supOn,keyboard([[ct.supEnd]],{is_persistent:true}));
    const admins=await supportAdmins(db);
    for(const a of admins)if(a!==chat)await send(env,a,"Обращение №"+tk.ticket_no+" принял "+(c.fio||m.from?.first_name||"администратор")+".");
    await supportLog(db,tk,"support_taken",{type:"admin",id:chat},{});
    return true;
  }

  // If this chat is an administrator currently handling a ticket, forward its message to the client.
  const adminTicket=c.admin?await db.assignedSupport(chat):null;
  if(adminTicket){
    if(txt==="⏹ Завершить диалог"||/^\/end\b/i.test(txt)){
      await supportClose(env,db,adminTicket,"closed by admin","supClosed");
      return true;
    }
    if(txt.startsWith("/"))return false;
    const clientChat=String(adminTicket.source_payload?.client_chat_id||"");
    await telegram(env,"copyMessage",{chat_id:clientChat,from_chat_id:chat,message_id:m.message_id});
    await db.updateSupport(adminTicket.ticket_no,{source_payload:Object.assign({},adminTicket.source_payload||{},{last_activity_at:new Date(now).toISOString()})});
    return true;
  }

  const ticket=await db.clientSupport(chat);
  if(ticket&&ticket.status==="working"){
    if(txt===t.supEnd||/^\/end\b/i.test(txt)){
      await supportClose(env,db,ticket,"closed by client","supClosed");
      return true;
    }
    if(txt.startsWith("/"))return false;
    const adminChat=String(ticket.assigned_admin||"");
    await telegram(env,"copyMessage",{chat_id:adminChat,from_chat_id:chat,message_id:m.message_id});
    await db.updateSupport(ticket.ticket_no,{source_payload:Object.assign({},ticket.source_payload||{},{last_activity_at:new Date(now).toISOString()})});
    return true;
  }

  if(c.step==="sup_q"){
    if(txt===t.cancel){
      await db.putChat(chat,{step:"",data:{}});
      await send(env,chat,t.cancelled,menuKb(lang,c.admin));
      return true;
    }
    if(txt.startsWith("/")){
      await db.putChat(chat,{step:"",data:{}});
      return false;
    }
    const codes=await db.codes(chat),clients=[];
    for(const code of codes){const client=await db.client(code);if(client)clients.push(client);}
    const info={code:codes.map(x=>PREFIX+x).join(", "),name:clients.find(x=>x.full_name)?.full_name||""};
    const preview=txt||m.caption||"[вложение]";
    const created=await db.createSupport(chat,info,m.message_id,preview);
    await db.putChat(chat,{step:"",data:{}});
    const admins=await supportAdmins(db);
    for(const a of admins){
      await send(env,a,"🆘 Обращение №"+created.ticket_no+"\nКлиент: "+(info.code||"не привязан")+(info.name?" · "+info.name:"")+"\n«"+String(preview).slice(0,150)+"»\nПринять: /take_"+created.ticket_no,adminKb());
    }
    await send(env,chat,t.supSent(created.ticket_no),menuKb(lang,c.admin));
    await supportLog(db,created,"support_opened",{type:"client",id:chat},{client_code:info.code});
    return true;
  }

  if(txt===t.m_sup||/^\/call\b/i.test(txt)){
    if(ticket){
      await send(env,chat,t.supBusy(ticket.ticket_no),menuKb(lang,c.admin));
      return true;
    }
    await db.putChat(chat,{step:"sup_q",data:{}});
    await send(env,chat,t.supAsk,keyboard([[t.cancel]]));
    return true;
  }

  // While waiting for an administrator, additional client messages are attached to the same ticket (max 20).
  if(ticket&&ticket.status==="open"&&!c.step&&txt!==t.m_my&&txt!==t.m_addr&&txt!==t.m_hist&&txt!==t.m_video&&txt!==t.m_lang&&txt!==t.m_sup&&txt!==t.m_trk&&!(c.admin&&["⚙️ Админ","📢 Новость","✉️ Клиенту","💬 Чат с клиентом","💬 Обращения","🔍 Найти посылку","📊 Статистика","🙋 Запросить ФИО","🎥 Загрузить видео","⬅️ Назад"].includes(txt))){
    const payload=ticket.source_payload||{},ids=payload.client_message_ids||[];
    if(ids.length<20){
      await db.updateSupport(ticket.ticket_no,{source_payload:Object.assign({},payload,{client_message_ids:ids.concat([m.message_id]),last_activity_at:new Date(now).toISOString()})});
    }
    await send(env,chat,t.supAdded,menuKb(lang,c.admin));
    return true;
  }
  return false;
}
async function supportSweep(env,db){
  const tickets=await db.rows("bot_support_tickets","select=*&status=in.(open,working)");
  const now=Date.now();
  for(const ticket of tickets){
    const last=Date.parse(ticket.source_payload?.last_activity_at||ticket.created_at||0);
    const limit=ticket.status==="working"?12*3600000:24*3600000;
    if(last&&now-last>limit)await supportClose(env,db,ticket,ticket.status==="working"?"auto: inactive":"auto: no admin response",ticket.status==="working"?"supClosed":"supNoAnswer");
  }
}
async function adminStats(db){
  const [clients,links,parcels]=await Promise.all([
    db.allClients(),db.rows("bot_client_telegram_links","select=client_code,chat_id"),
    db.rows("bot_parcels","select=client_code,amount,issued,status")
  ]);
  const chats=new Set(links.map(x=>x.chat_id));
  const linked=new Set(links.map(x=>x.client_code));
  const waiting=parcels.filter(p=>!p.issued);
  const debts=parcels.filter(p=>p.status==="долг"||p.status==="debt");
  return "Подключено клиентов: "+linked.size+" (чатов "+chats.size+")\nБез ФИО: "+clients.filter(x=>linked.has(x.client_code)&&!x.full_name).length+
    "\nНе выдано: "+waiting.length+" посылок на "+fmt(waiting.reduce((n,p)=>n+Number(p.amount||0),0),2)+" сом"+
    "\nДолги: "+fmt(debts.reduce((n,p)=>n+Number(p.amount||0),0),2)+" сом";
}
async function supportStartByAdmin(env,db,adminChat,adminName,clientChat){
  const active=await db.assignedSupport(adminChat);
  if(active)return send(env,adminChat,"Сначала завершите текущий диалог №"+active.ticket_no+".",keyboard([["⏹ Завершить диалог"]],{is_persistent:true}));
  const existing=await db.clientSupport(clientChat);
  if(existing&&existing.status==="open"){
    const claimed=await db.patch("bot_support_tickets","ticket_no=eq."+encodeURIComponent(existing.ticket_no)+"&status=eq.open",{status:"working",assigned_admin:adminChat,source_payload:Object.assign({},existing.source_payload,{last_activity_at:new Date().toISOString()})});
    if(!claimed?.length)return send(env,adminChat,"Обращение уже принял другой администратор.",adminKb());
    const ticket=claimed[0],ids=ticket.source_payload.client_message_ids||[];
    await send(env,adminChat,"Вы на связи с клиентом "+(ticket.client_code||"не привязан")+(ticket.client_name_snapshot?" · "+ticket.client_name_snapshot:"")+" (№"+ticket.ticket_no+"). Пишите ответ: он уйдёт клиенту.",keyboard([["⏹ Завершить диалог"]],{is_persistent:true}));
    for(const id of ids)await telegram(env,"copyMessage",{chat_id:adminChat,from_chat_id:clientChat,message_id:id});
    const cl=await db.chat(clientChat),t=TX[cl.lang||"ru"];
    await send(env,clientChat,t.supOn,keyboard([[t.supEnd]],{is_persistent:true}));
    for(const a of await supportAdmins(db))if(a!==adminChat)await send(env,a,"Обращение №"+ticket.ticket_no+" принял "+adminName+".");
    await supportLog(db,ticket,"support_taken",{type:"admin",id:adminChat},{});
    return true;
  }
  if(existing)return send(env,adminChat,"Клиент уже в диалоге с другим администратором.",adminKb());
  const codes=await db.codes(clientChat),clients=[];
  for(const code of codes){const cl=await db.client(code);if(cl)clients.push(cl);}
  const info={code:codes.map(x=>PREFIX+x).join(", "),name:clients.find(x=>x.full_name)?.full_name||""};
  const ticketNo=String(await db.rpc("bot_next_support_ticket")).replace(/^"|"$/g,"");
  const row={ticket_no:ticketNo,created_at:new Date().toISOString(),client_code:info.code||null,client_name_snapshot:info.name||null,assigned_admin:adminChat,status:"working",source_payload:{client_chat_id:String(clientChat),client_message_ids:[],last_activity_at:new Date().toISOString(),started_by_admin:true}};
  await db.insert("bot_support_tickets",row);
  await send(env,adminChat,"Диалог №"+ticketNo+" с клиентом "+(info.code||"не привязан")+(info.name?" · "+info.name:"")+" начат. Пишите: сообщения уйдут клиенту.",keyboard([["⏹ Завершить диалог"]],{is_persistent:true}));
  const cl=await db.chat(clientChat),t=TX[cl.lang||"ru"];
  await send(env,clientChat,t.supOn,keyboard([[t.supEnd]],{is_persistent:true}));
  await supportLog(db,row,"support_started_by_admin",{type:"admin",id:adminChat},{});
  return true;
}
async function adminRoute(env,db,m,c,chat,txt,lang){
  const sendAdmin=(x,k=adminKb())=>send(env,chat,x,k);
  const reset=()=>db.putChat(chat,{step:"",data:{}});
  if(txt==="⬅️ Назад"||txt==="Отмена"){await reset();return send(env,chat,"Готово.",menuKb(lang,true));}
  if(txt==="💬 Чат с клиентом"){await db.putChat(chat,{step:"a_chat_code",data:{}});return sendAdmin("Код клиента или телефон?",keyboard([["Отмена"]]));}
  if(c.step==="a_chat_code"){
    const q=phoneDigits(txt),clients=await db.allClients();
    const found=q.length>=7?clients.filter(x=>phoneDigits(x.phone).slice(-9)===q.slice(-9)):clients.filter(x=>clientNum(x.client_code)===clientNum(q));
    const codes=new Set(found.map(x=>x.client_code));
    const links=await db.rows("bot_client_telegram_links","select=client_code,chat_id");
    const target=links.find(x=>codes.has(x.client_code));
    await reset();
    if(!target)return sendAdmin("У этого клиента нет Telegram.");
    return supportStartByAdmin(env,db,chat,c.fio||m.from?.first_name||"администратор",String(target.chat_id));
  }
  if(txt==="💬 Обращения"){
    const open=await db.openSupport();
    return sendAdmin(open.length?"Открытые обращения:\n"+open.map(x=>"№"+x.ticket_no+" · "+(x.client_code||"не привязан")+(x.client_name_snapshot?" · "+x.client_name_snapshot:"")+" → /take_"+x.ticket_no).join("\n"):"Открытых обращений нет.");
  }
  if(txt==="📊 Статистика")return sendAdmin(await adminStats(db));
  if(txt==="🔍 Найти посылку"){await db.putChat(chat,{step:"a_find",data:{}});return sendAdmin("Трек-код (минимум 4 последних символа)?",keyboard([["Отмена"]]));}
  if(c.step==="a_find"){
    const q=norm(txt);
    if(q.length<4||!/^[A-Z0-9]+$/.test(q))return sendAdmin("Введите минимум 4 последних символа трека (латинские буквы и цифры).",keyboard([["Отмена"]]));
    const parcels=await db.rows("bot_parcels","select=*&order=received_at.desc");
    const matches=parcels.filter(p=>!p.issued||p.status==="долг"||p.status==="debt").filter(p=>norm(p.tracking_code).endsWith(q)).slice(0,10);
    await reset();
    return sendAdmin(matches.length?matches.map(p=>p.tracking_code+"\n"+p.client_code+" · партия "+p.batch_name+(p.shelf?" · полка "+p.shelf:"")+"\n"+fmt(p.weight_kg,3)+" кг · "+fmt(p.amount,2)+" сом · "+(!p.issued?"ждёт выдачи":"выдан в долг")).join("\n\n"):"Такого трека нет.");
  }
  if(txt==="📢 Новость"){await db.putChat(chat,{step:"a_news_ru",data:{}});return sendAdmin("Пришлите текст новости на русском (можно с фото).",keyboard([["Отмена"]]));}
  if(c.step==="a_news_ru"){
    const photo=m.photo?.[m.photo.length-1]?.file_id||"";
    const text=String(m.caption||m.text||"").trim();
    if(!text)return sendAdmin("Пришлите текст новости на русском (можно с фото).",keyboard([["Отмена"]]));
    await db.putChat(chat,{step:"a_news_ky",data:{ru:text,photo}});
    return sendAdmin("Теперь текст на кыргызском. Или «Пропустить»: тогда всем уйдёт русский.",keyboard([["Пропустить"],["Отмена"]]));
  }
  if(c.step==="a_news_ky"){
    const data=Object.assign({},c.data||{});if(txt!=="Пропустить")data.ky=txt;
    await db.putChat(chat,{step:"a_news_aud",data});
    return sendAdmin("Кому отправить?",keyboard([["Всем подключённым"],["Только с невыданными"],["Отмена"]]));
  }
  if(c.step==="a_news_aud"){
    const kind=txt==="Всем подключённым"?"all":txt==="Только с невыданными"?"wait":"";
    if(!kind)return sendAdmin("Выберите кнопкой.",keyboard([["Всем подключённым"],["Только с невыданными"],["Отмена"]]));
    const links=await db.rows("bot_client_telegram_links","select=client_code,chat_id");
    const parcels=kind==="wait"?await db.rows("bot_parcels","select=client_code&issued=eq.false"):[];
    const allowed=kind==="wait"?new Set(parcels.map(p=>p.client_code)):null;
    const chats=new Set(links.filter(x=>!allowed||allowed.has(x.client_code)).map(x=>x.chat_id));
    const job="news-"+Date.now(), data=c.data||{};
    const items=[];
    for(const target of chats){
      const dest=await db.chat(target),text=dest.lang==="ky"&&data.ky?data.ky:data.ru;
      await db.insert("bot_broadcast_queue",{task:job,chat_id:String(target),message_text:text,photo_ref:data.photo||null,status:"pending",owner:chat,created_at:new Date().toISOString()});
      items.push(target);
    }
    await reset();await supportLog(db,{ticket_no:job},"broadcast_created",{type:"admin",id:chat},{recipients:items.length,kind});
    await runBroadcastQueue(env,db);
    return sendAdmin("Поставлено в очередь: "+items.length+". Итог пришлю, когда отправится.");
  }
  if(txt==="✉️ Клиенту"){await db.putChat(chat,{step:"a_one_code",data:{}});return sendAdmin("Код клиента или телефон?",keyboard([["Отмена"]]));}
  if(c.step==="a_one_code"){
    const q=phoneDigits(txt);
    const clients=await db.allClients();
    const targets=q.length>=7?clients.filter(x=>phoneDigits(x.phone).slice(-9)===q.slice(-9)):clients.filter(x=>clientNum(x.client_code)===clientNum(q));
    const codes=new Set(targets.map(x=>x.client_code));
    const links=await db.rows("bot_client_telegram_links","select=client_code,chat_id");
    const chats=[...new Set(links.filter(x=>codes.has(x.client_code)).map(x=>x.chat_id))];
    if(!chats.length){await reset();return sendAdmin("У этого клиента нет Telegram.");}
    await db.putChat(chat,{step:"a_one_text",data:{chats}});
    return sendAdmin("Отправьте или перешлите сообщение (текст, фото, видео, файл, голосовое). Клиент получит его от бота.",keyboard([["Отмена"]]));
  }
  if(c.step==="a_one_text"){
    const targets=c.data.chats||[];
    for(const target of targets)await telegram(env,"copyMessage",{chat_id:target,from_chat_id:chat,message_id:m.message_id});
    await reset();return sendAdmin("Отправляю.");
  }
  if(txt==="🙋 Запросить ФИО"){
    const links=await db.rows("bot_client_telegram_links","select=client_code,chat_id");
    const clients=await db.allClients(), missing=new Set(clients.filter(x=>!x.full_name).map(x=>x.client_code));
    const byChat={};links.filter(x=>missing.has(x.client_code)).forEach(x=>(byChat[x.chat_id]??=[]).push(x.client_code));
    for(const [target,codes] of Object.entries(byChat)){
      const dest=await db.chat(target);await db.putChat(target,{step:"fio_old",data:{codes}});
      await send(env,target,TX[dest.lang||"ru"].askFio,menuKb(dest.lang||"ru",dest.admin));
    }
    return sendAdmin("Запрос ФИО отправлен: "+Object.keys(byChat).length+" чатов.");
  }
  if(txt==="🎥 Загрузить видео"){await db.putChat(chat,{step:"a_video",data:{}});return sendAdmin("Пришлите видеоинструкцию.",keyboard([["Отмена"]]));}
  if(c.step==="a_video"){
    const file=m.video?.file_id||m.video_note?.file_id||((m.document&&/video/.test(m.document.mime_type||""))?m.document.file_id:"");
    if(!file)return sendAdmin("Пришлите видео файлом или как видео.",keyboard([["Отмена"]]));
    await db.upsert("bot_settings",{setting_key:"video_file_id",setting_value:file,updated_at:new Date().toISOString()},"setting_key");
    await reset();return sendAdmin("Видеоинструкция сохранена. Новые клиенты получат её вместе с адресом.");
  }
  return sendAdmin("Выберите действие.");
}

async function processMessage(env,db,m,preloaded={}){
  if(!m?.chat?.id)return;
  const chat=String(m.chat.id),txt=String(m.text||"").trim();
  let c=preloaded.session||await db.chat(chat);
  let lang=c.lang||"ru",t=TX[lang];
  const reply=(s,k)=>send(env,chat,s,k||menuKb(lang,c.admin));
  const contact=m.contact||null;
  const shared=!!(contact&&m.from&&contact.user_id===m.from.id);
  const phone=phoneDigits(contact?contact.phone_number:txt);
  const validPhone=!!contact||/^[+\d][\d\s()+-]{7,}$/.test(txt);
  const mine=preloaded.codes||await db.codes(chat);

  if(/^\/admin\b/i.test(txt)){
    const key=txt.replace(/^\/admin\s*/i,"");
    const staff=key?await authenticateAdmin(db,chat,key):null;
    if(!staff)return reply("Нет доступа.");
    c=await db.chat(chat);
    return send(env,chat,"Вы вошли как админ: "+(staff.display_name||"администратор")+". Кнопка «⚙️ Админ» в меню.",menuKb(lang,true));
  }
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

  if(await supportRoute(env,db,m,c,chat,txt,lang))return;
  if(txt==="⚙️ Админ"&&c.admin)return reply("Админ-меню",adminKb());
  if(c.admin&&(c.step.startsWith("a_")||["📢 Новость","✉️ Клиенту","💬 Чат с клиентом","💬 Обращения","🔍 Найти посылку","📊 Статистика","🙋 Запросить ФИО","🎥 Загрузить видео","⬅️ Назад"].includes(txt)))return adminRoute(env,db,m,c,chat,txt,lang);

  const mainActions=[t.m_my,t.m_addr,t.m_video,t.m_lang,t.m_trk,t.m_sup,t.m_hist];
  if(c.step&&(txt===t.back||txt===t.cancel||txt==="/back"||txt==="/menu")){
    await db.putChat(chat,{step:"",data:{}});
    return send(env,chat,t.cancelled,menuKb(lang,c.admin));
  }
  if(c.step&&mainActions.includes(txt)){
    await db.putChat(chat,{step:"",data:{}});
    c=await db.chat(chat);
  }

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
      const linkedClients=[];
      for(const x of c.data.codes){await db.link(x,chat,m.from);const cl=await db.client(x);if(cl)linkedClients.push(cl);}
      const missing=linkedClients.filter(x=>!x.full_name).map(x=>x.client_code);
      await db.putChat(chat,{phone:c.data.phone,step:missing.length?"fio_old":"",data:missing.length?{codes:missing}:{}});
      return reply(t.linked(c.data.codes.map(x=>PREFIX+x).join(", "))+(missing.length?"\n"+t.askFio:""),missing.length?{remove_keyboard:true}:undefined);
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
  if(c.step.indexOf("h_")===0){
    if(txt.startsWith("/")||[t.m_my,t.m_addr,t.m_video,t.m_lang,t.m_trk,t.m_sup].includes(txt)){await db.putChat(chat,{step:"",data:{}});c=await db.chat(chat);}
    else return historyStep(env,db,c,chat,txt,mine,t,lang);
  }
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
    for(let i=0;i<mine.length;i++){const code=mine[i];await send(env,chat,"Клиент "+PREFIX+code);await send(env,chat,address.replace(/\{КОД\}/g,code),i===mine.length-1?menuKb(lang,c.admin):undefined);}
    return;
  }
  if(txt===t.m_video){
    const video=await db.setting("video_file_id");
    return video?telegram(env,"sendVideo",{chat_id:chat,video,caption:t.videoCap}):reply(t.noVideo);
  }
  if(c.step.indexOf("h_")===0){
    if(txt.startsWith("/")||[t.m_my,t.m_addr,t.m_video,t.m_lang,t.m_trk,t.m_sup].includes(txt)){
      await db.putChat(chat,{step:"",data:{}});c=await db.chat(chat);
    } else return historyStep(env,db,c,chat,txt,mine,t,lang);
  }
  if(txt===t.m_hist||txt.toLowerCase().startsWith("/history")){
    if(!mine.length)return reply(t.notLinked,{remove_keyboard:true});
    if(mine.length===1){await db.putChat(chat,{step:"h_per",data:{code:mine[0]}});return reply(t.hAsk,keyboard([[t.h7,t.hM],[t.hPM,t.hC],[t.cancel]]));}
    await db.putChat(chat,{step:"h_code",data:{}});
    return reply(t.hPickCode,keyboard(mine.map(x=>[PREFIX+x]).concat([[t.cancel]])));
  }
  if(txt==="⚙️ Админ"&&c.admin)return reply("Админ-меню",adminKb());
  if(c.admin&&(c.step.startsWith("a_")||["📢 Новость","✉️ Клиенту","💬 Чат с клиентом","💬 Обращения","🔍 Найти посылку","📊 Статистика","🙋 Запросить ФИО","🎥 Загрузить видео","⬅️ Назад"].includes(txt)))return adminRoute(env,db,m,c,chat,txt,lang);
  if(await supportRoute(env,db,m,c,chat,txt,lang))return;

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


async function runBroadcastQueue(env,db){
  const staleBefore=new Date(Date.now()-10*60*1000).toISOString();
  await db.patch("bot_broadcast_queue","status=eq.processing&updated_at=lt."+encodeURIComponent(staleBefore),{status:"pending",updated_at:new Date().toISOString()});
  const rows=await db.rows("bot_broadcast_queue","select=*&status=eq.pending&order=job_id.asc&limit=50");
  const completedJobs=new Set(rows.map(x=>x.task));
  for(const row of rows){
    const claim=await db.patch("bot_broadcast_queue","job_id=eq."+row.job_id+"&status=eq.pending",{status:"processing",attempts:Number(row.attempts||0)+1,updated_at:new Date().toISOString()});
    if(!claim?.length)continue;
    try{
      if(row.photo_ref)await telegram(env,"sendPhoto",{chat_id:row.chat_id,photo:row.photo_ref,caption:row.message_text||""});
      else await telegram(env,"sendMessage",{chat_id:row.chat_id,text:row.message_text||""});
      await db.patch("bot_broadcast_queue","job_id=eq."+row.job_id,{status:"sent",last_error:null,updated_at:new Date().toISOString()});
    }catch(err){
      const message=String(err).slice(0,250),retry=/429|Too Many Requests|5\d\d|timeout|fetch failed/i.test(message);
      const status=retry&&Number(row.attempts||0)<5?"pending":"failed";
      await db.patch("bot_broadcast_queue","job_id=eq."+row.job_id,{status,last_error:message,updated_at:new Date().toISOString()});
      if(status==="pending")break;
    }
  }
  for(const job of completedJobs){
    const remain=await db.rows("bot_broadcast_queue","select=job_id&task=eq."+encodeURIComponent(job)+"&status=in.(pending,processing)&limit=1");
    if(remain.length)continue;
    const all=await db.rows("bot_broadcast_queue","select=status&task=eq."+encodeURIComponent(job));
    const ownerRow=await db.one("bot_broadcast_queue","select=owner&task=eq."+encodeURIComponent(job)+"&limit=1");
    if(ownerRow?.owner){
      const sent=all.filter(x=>x.status==="sent").length,failed=all.filter(x=>x.status==="failed").length;
      await send(env,ownerRow.owner,"Рассылка завершена: доставлено "+sent+", ошибок "+failed+".",adminKb());
    }
  }
}

async function clientPersonalLink(env,db,code){
  const page=await db.setting("personal_page_url");
  if(!page||!env.CLIENT_LINK_SECRET)return "";
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.CLIENT_LINK_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("client:"+clientNum(code)));
  const token=Array.from(new Uint8Array(sig)).map(b=>b.toString(16).padStart(2,"0")).join("").slice(0,24);
  return page+(page.includes("#")?"&":"#")+"c="+clientNum(code)+"&t="+token;
}
async function markUnavailable(db,chat,description){
  const d=String(description||"");
  if(/bot was blocked|chat not found|user is deactivated|bot was kicked|kicked from the group/i.test(d)){
    await db.patch("bot_telegram_accounts","chat_id=eq."+encodeURIComponent(chat),{connected:false,status:"недоступен: "+d.slice(0,150),updated_at:new Date().toISOString()});
    return true;
  }
  return false;
}
async function notifyBatch(env,db,batch){
  const parcels=await db.rows("bot_parcels","select=*&batch_name=eq."+encodeURIComponent(batch)+"&issued=eq.false");
  if(!parcels.length)return {ok:false,error:"В партии «"+batch+"» нет невыданных посылок"};
  const by={};
  parcels.forEach(p=>{
    const k=String(p.client_code),o=by[k]||(by[k]={code:k,n:0,kg:0,sum:0});
    o.n++;o.kg+=Number(p.weight_kg||0);o.sum+=Number(p.amount||0);
  });
  const links=await db.rows("bot_client_telegram_links","select=client_code,chat_id");
  const result={ok:true,sent:0,skipped:0,errors:0,noLink:0};
  for(const [code,o] of Object.entries(by)){
    const chats=links.filter(x=>x.client_code===code).map(x=>String(x.chat_id));
    if(!chats.length){result.noLink++;continue;}
    const sig=o.n+"|"+fmt(o.sum,2);
    for(const chat of chats){
      const prior=await db.one("bot_notification_log","select=notification_id,source_payload&batch_name=eq."+encodeURIComponent(batch)+"&client_code=eq."+encodeURIComponent(code)+"&chat_id=eq."+encodeURIComponent(chat)+"&status=eq.sent");
      if(prior&&prior.source_payload?.signature===sig){result.skipped++;continue;}
      const c=await db.chat(chat),lang=c.lang==="ky"?"ky":"ru",link=await clientPersonalLink(env,db,code);
      const text=lang==="ky"
        ?"Саламатсызбы! Партия "+batch+".\nКардар "+PREFIX+code+": "+o.n+" посылка келди, салмагы "+fmt(o.kg,3)+" кг, төлөө керек: "+fmt(o.sum,2)+" сом."+(link?"\nПосылкаларды көрүү: "+link:"")
        :"Здравствуйте! Партия "+batch+".\nКлиент "+PREFIX+code+": приехало "+o.n+" посылок, вес "+fmt(o.kg,3)+" кг, к оплате "+fmt(o.sum,2)+" сом."+(link?"\nСмотреть посылки: "+link:"");
      try{
        await send(env,chat,text,menuKb(lang,c.admin));
        await db.insert("bot_notification_log",{batch_name:String(batch),client_code:code,chat_id:chat,parcel_count:o.n,amount:o.sum,sent_at:new Date().toISOString(),status:"sent",source_payload:{signature:sig,weight_kg:o.kg}});
        result.sent++;
      }catch(err){
        result.errors++;await markUnavailable(db,chat,String(err));
        await db.insert("bot_notification_log",{batch_name:String(batch),client_code:code,chat_id:chat,parcel_count:o.n,amount:o.sum,sent_at:new Date().toISOString(),status:"error",source_payload:{signature:sig,error:String(err).slice(0,200)}});
      }
    }
  }
  return result;
}
async function notifyIssued(env,db,items){
  const links=await db.rows("bot_client_telegram_links","select=client_code,chat_id"),result={sent:0,errors:0};
  for(const item of items||[]){
    const code=String(item.client_code||""),chats=links.filter(x=>x.client_code===code).map(x=>String(x.chat_id));
    for(const chat of chats){
      const c=await db.chat(chat),t=TX[c.lang==="ky"?"ky":"ru"];
      const n=Number(item.count||0),sum=Number(item.amount||0),debt=Number(item.debt||0);
      try{
        await send(env,chat,t.issued(n,sum,debt),menuKb(c.lang,c.admin));
        await db.insert("bot_notification_log",{batch_name:null,client_code:code,chat_id:chat,parcel_count:n,amount:sum,sent_at:new Date().toISOString(),status:"issued",source_payload:{kind:"issued",debt}});
        result.sent++;
      }catch(err){result.errors++;await markUnavailable(db,chat,String(err));}
    }
  }
  return result;
}
function russianWord(n){const x=Math.abs(Number(n))%100,y=x%10;if(x>10&&x<20)return "посылок";if(y>1&&y<5)return "посылки";if(y===1)return "посылка";return "посылок";}
async function remindUnissued(env,db){
  const [parcels,links]=await Promise.all([
    db.rows("bot_parcels","select=client_code,received_at,weight_kg,amount,issued&issued=eq.false"),
    db.rows("bot_client_telegram_links","select=client_code,chat_id")
  ]);
  const groups={};
  parcels.forEach(p=>{
    const code=String(p.client_code),o=groups[code]||(groups[code]={code,n:0,kg:0,sum:0,oldest:new Date(p.received_at)});
    o.n++;o.kg+=Number(p.weight_kg||0);o.sum+=Number(p.amount||0);
    if(new Date(p.received_at)<o.oldest)o.oldest=new Date(p.received_at);
  });
  const old=await db.rows("bot_reminders","select=*"),state={};old.forEach(x=>state[x.client_code]=x);
  for(const code of Object.keys(state))if(!groups[code])await db.remove("bot_reminders","client_code=eq."+encodeURIComponent(code));
  const days=Math.max(1,Number(await db.setting("remind_days"))||7),max=Math.max(1,Number(await db.setting("remind_max"))||3);
  const now=Date.now(),result={sent:0,errors:0};
  for(const [code,o] of Object.entries(groups)){
    const st=state[code],count=Number(st?.sent_count||0);
    if(count>=max)continue;
    const ref=count===0?o.oldest:new Date(st?.last_sent_at||o.oldest);
    if(now-ref.getTime()<days*86400000)continue;
    const chats=links.filter(x=>x.client_code===code).map(x=>String(x.chat_id));
    if(!chats.length)continue;
    const link=await clientPersonalLink(env,db,code);
    const elapsed=Math.floor((now-o.oldest.getTime())/86400000);
    const text="Напоминание "+(count+1)+" из "+max+". Клиент "+PREFIX+code+": ваши посылки ждут выдачи: "+
      o.n+" "+russianWord(o.n)+", вес "+fmt(o.kg,3)+" кг, к оплате "+fmt(o.sum,2)+" сом. Самая старая приехала "+
      elapsed+" дн. назад."+(link?"\nСмотреть посылки: "+link:"");
    let ok=false;
    for(const chat of chats){
      try{await send(env,chat,text,menuKb((await db.chat(chat)).lang||"ru"));ok=true;result.sent++;}
      catch(err){result.errors++;await markUnavailable(db,chat,String(err));}
    }
    if(ok)await db.upsert("bot_reminders",{client_code:code,sent_count:count+1,last_sent_at:new Date().toISOString()},"client_code");
  }
  return result;
}

async function handleUpdate(env,update){
  if(!update?.update_id)return;
  const db=new Store(env);
  const dedupe=await db.insert("bot_update_deduplication",{update_id:update.update_id},"resolution=ignore-duplicates,return=representation");
  // Unique-key conflict is ignored by PostgREST; an empty array means this update was already claimed.
  if(!Array.isArray(dedupe)||dedupe.length===0)return;
  if(!update.message)return;
  const chat=String(update.message.chat?.id||"");
  const [session,clientTicket,adminTicket,codes]=await Promise.all([db.chat(chat),db.clientSupport(chat),db.assignedSupport(chat),db.codes(chat)]);
  const bypassRate=!!(clientTicket||adminTicket||session.step==="sup_q");
  const lease=crypto.randomUUID();
  const claim=await db.rpc("bot_claim_chat_update",{p_chat_id:chat,p_token:lease,p_now:new Date().toISOString(),p_bypass_rate:bypassRate});
  if(claim!=="ok"){
    await db.remove("bot_update_deduplication","update_id=eq."+encodeURIComponent(update.update_id)).catch(()=>{});
    if(claim==="rate_limited")return;
    throw new Error("Chat is busy; Telegram should retry this update");
  }
  try {
    await processMessage(env,db,update.message,{session,codes});
  } catch(err) {
    await db.remove("bot_update_deduplication","update_id=eq."+encodeURIComponent(update.update_id)).catch(()=>{});
    throw err;
  } finally {
    await db.rpc("bot_release_chat_update",{p_chat_id:chat,p_token:lease}).catch(()=>{});
  }
}
export const __test={historyHtml,renderHistoryPdf,parseHistoryDate,historyPeriod};

export default {
  async queue(batch,env){
    for(const message of batch.messages){
      try{
        if(!env.SUPABASE_URL||!supabaseServiceRoleKey(env)||!env.TELEGRAM_BOT_TOKEN)throw new Error("Queue consumer secrets are not configured");
        await handleUpdate(env,message.body);
        message.ack();
      }catch(err){
        console.error(JSON.stringify({event:"telegram_queue_message_failed",message_id:message.id,attempts:message.attempts,error:String(err).slice(0,300)}));
        message.retry({delaySeconds:Math.min(60,5*Number(message.attempts||1))});
      }
    }
  },
  async scheduled(event,env,ctx){
    if(!env.SUPABASE_URL||!supabaseServiceRoleKey(env)||!env.TELEGRAM_BOT_TOKEN)return;
    const db=new Store(env);
    const tasks=[runBroadcastQueue(env,db),supportSweep(env,db)];
    if(event.cron==="0 3 * * *")tasks.push(remindUnissued(env,db));
    ctx.waitUntil(Promise.all(tasks).catch(err=>console.error("scheduled_tasks_failed",String(err).slice(0,300))));
  },
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(request.method==="GET"&&url.pathname==="/health")return Response.json({ok:true,service:"cargo-telegram-migration-test",time:new Date().toISOString()});
    if(request.method==="POST"&&url.pathname.startsWith("/internal/")){
      if(!env.INTERNAL_API_SECRET||!safeEqual(request.headers.get("X-Cargo-Internal-Secret"),env.INTERNAL_API_SECRET))return new Response("Unauthorized",{status:401});
      if(!env.TELEGRAM_BOT_TOKEN||!env.WEBHOOK_SECRET)return new Response("Telegram secrets are not configured",{status:503});
      if(!env.SUPABASE_URL||!supabaseServiceRoleKey(env)||!env.TELEGRAM_BOT_TOKEN)return new Response("Worker secrets are not configured",{status:503});
      const db=new Store(env);let body;try{body=await request.json();}catch{return new Response("Bad JSON",{status:400});}
      try{
        if(url.pathname==="/internal/notify-batch"){
          const result=await notifyBatch(env,db,String(body.batch_name||""));
          return Response.json(result,{status:result.ok?200:400});
        }
        if(url.pathname==="/internal/notify-issued"){
          if(!Array.isArray(body.items))return Response.json({ok:false,error:"items must be an array"},{status:400});
          return Response.json({ok:true,...await notifyIssued(env,db,body.items)});
        }
      }catch(err){console.error("internal_notification_failed",String(err).slice(0,300));return new Response("Temporary processing failure",{status:500});}
      return new Response("Not found",{status:404});
    }
    if(request.method!=="POST"||url.pathname!=="/webhook")return new Response("Not found",{status:404});
    const supplied=request.headers.get("X-Telegram-Bot-Api-Secret-Token")||"";
    if(!env.WEBHOOK_SECRET||!safeEqual(supplied,env.WEBHOOK_SECRET))return new Response("Unauthorized",{status:401});
    if(!env.UPDATES_QUEUE)return new Response("Update queue is not configured",{status:503});
    let update;
    try{update=await request.json();}catch{return new Response("Bad JSON",{status:400});}
    try {
      await env.UPDATES_QUEUE.send(update,{contentType:"json"});
      return Response.json({ok:true,queued:true});
    } catch(err) {
      console.error(JSON.stringify({event:"telegram_enqueue_failed",update_id:update?.update_id,error:String(err).slice(0,300)}));
      return new Response("Temporary queue failure",{status:500});
    }
  }
};
