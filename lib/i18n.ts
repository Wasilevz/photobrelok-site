export type Locale = "ru" | "ro";
export type DeliveryMethod = "posta" | "novapost" | "pickup" | "courier" | "taxi" | "later";

/** Способы, которые клиент выбирает в форме (такси — уточнение срочного самовывоза). */
export type FormMethod = "pickup" | "courier" | "posta" | "novapost";

export interface Dict {
  meta: {
    title: string;
    description: string;
  };
  home: {
    title: string;
    subtitle: string;
    priceLine: (price: number) => string;
    slotHint: string;
    helperEmpty: string;
    helperMore: (n: number) => string;
    helperReady: string;
    ctaUpload: string;
    ctaOrder: string;
    photoCount: (n: number) => string;
    replace: string;
    remove: string;
    moveLeft: string;
    moveRight: string;
    photoAlreadyAdded: (n: number) => string;
    photosAlreadyAdded: (list: string) => string;
    uploadTruncated: (added: number, total: number) => string;
    heicFailed: (name: string) => string;
    draftRestored: (n: number) => string;
    draftClear: string;
    draftLost: (n: number) => string;
  };
  cropper: {
    progress: (cur: number, total: number) => string;
    zoomLow: string;
    zoomHigh: string;
    zoomLabel: string;
    skip: string;
    cancel: string;
    crop: string;
    hint: string;
    acceptAll: (n: number) => string;
  };
  orderModal: {
    close: string;
    back: string;
    steps: [string, string, string];
    stepAria: (n: number, name: string, done: boolean) => string;
    closeTitle: string;
    closeText: string;
    closeStay: string;
    closeLeave: string;
    next: string;
    submit: string;
    submitting: string;
    uploading: (done: number, total: number) => string;
    finishing: string;
    sendToTelegram: string;
    lei: (n: number | string) => string;
    free: string;
    change: string;
    way: {
      title: string;
      postNote: string;
      names: Record<FormMethod, string>;
      hints: Record<FormMethod, string>;
    };
    place: {
      pickupHere: string;
      pickupAddress: string;
      pickupHours: string;
      pickupDays: string;
      map: string;
      address: string;
      addressPlaceholder: string;
      addressError: string;
      city: string;
      cityPlaceholder: string;
      cityError: string;
      index: string;
      indexError: string;
      district: string;
      districtPlaceholder: string;
      districtError: string;
      street: string;
      streetPlaceholder: string;
      branch: string;
      branchError: string;
    };
    when: {
      labels: Record<FormMethod, string>;
      choose: string;
      chooseError: string;
      expired: string;
      from: (day: string) => string;
      pickupHours: string;
      earlier: string;
      later: string;
      closeCalendar: string;
      weekdays: string[];
      urgent: string;
      urgentPrice: string;
      urgentHint: string;
      howAria: string;
      howSelf: string;
      howTaxi: string;
      taxiAddress: string;
    };
    contacts: {
      title: string;
      name: string;
      namePlaceholder: string;
      nameError: string;
      surname: string;
      surnamePlaceholder: string;
      surnameError: string;
      phone: string;
      phoneRequired: string;
      phoneDigits: (n: number) => string;
      phoneForeign: string;
    };
    pay: {
      title: string;
      card: string;
      cardHint: string;
      mail: string;
      mailHint: (fee: string) => string;
      cardNote: string;
      mailNote: string;
      cardSum: (delivery: number) => string;
      mailSum: (delivery: number, fee: string) => string;
      totalCard: (sum: string) => string;
      totalMail: (sum: string) => string;
      onReceipt: (sum: string) => string;
      keychain: string;
      taxi: string;
      taxiPrice: string;
      urgentTomorrow: (day: string) => string;
    };
    consent: {
      label: string;
      link: string;
      error: string;
      photoNote: string;
    };
  };
  errors: {
    genericSubmit: string;
    unknown: string;
    uploadFailed: string;
    uploadTimeout: string;
    photoUnreadable: (numbers: string) => string;
  };
  thanks: {
    orderAccepted: string;
    accepted: string;
    orderNumber: string;
    willContact: string;
    sameOrderBadge: string;
    todayOnly: string;
    upsellTitle1: string;
    upsellDiscount: string;
    upsellDescPre: string;
    upsellDescBold: string;
    upsellDescPost: string;
    regularPrice: string;
    discountPrice: string;
    currency: string;
    youSave: string;
    saveAmount: string;
    adding: string;
    addUpsell: string;
    noThanks: string;
    upsellErrorGeneric: string;
    acceptedTitle: string;
    acceptedDescLine1: string;
    acceptedDescLine2: string;
    neutralTitle: string;
    neutralExpired: string;
    neutralDeclined: string;
    paymentTitle: string;
    paymentSub: string;
    paymentCardTitle: string;
    paymentCardSub: string;
    backToSite: string;
  };
}

export const translations: Record<Locale, Dict> = {
  ru: {
    meta: {
      title: "Брелок из катушки Kodak с вашими фото | Photobrelok",
      description:
        "6–10 ваших кадров на плёнке в катушке Kodak. Макет бесплатно за 24 часа, брелок за 1–2 дня, оплата при получении.",
    },
    home: {
      title: "Брелок из катушки Kodak с вашими фото",
      subtitle:
        "Загрузите от 6 до 10 любимых фото — мы напечатаем их на плёнке и сделаем уникальный брелок",
      priceLine: (price: number) => `${price} лей · Оплата при получении`,
      slotHint: "+ фото",
      helperEmpty: "Нажмите на кадр → выберите от 6 до 10 фото",
      helperMore: (n: number) => `Ещё ${n} фото до заказа (минимум 6)`,
      helperReady: "Отлично! Минимум 6 фото есть — можно оформить заказ",
      ctaUpload: "Выбрать фото",
      ctaOrder: "Получить бесплатный макет",
      photoCount: (n: number) => `${n}/10 фото`,
      replace: "Заменить",
      remove: "Удалить",
      moveLeft: "Сдвинуть влево",
      moveRight: "Сдвинуть вправо",
      photoAlreadyAdded: (n: number) =>
        `Это фото уже добавлено (кадр ${n}) — выберите другое`,
      photosAlreadyAdded: (list: string) =>
        `Эти фото уже добавлены (кадры ${list}) — пропущены`,
      uploadTruncated: (added: number, total: number) =>
        `Добавлено ${added} из ${total} фото — все слоты заполнены (максимум 10)`,
      heicFailed: (name: string) => `Не получилось открыть фото ${name} — сделайте скриншот или выберите другое`,
      draftRestored: (n: number) => `Вернули ваши фото: ${n}`,
      draftClear: "Начать заново",
      draftLost: (n: number) => `Не удалось вернуть фото: ${n}. Добавьте их заново.`,
    },
    cropper: {
      progress: (cur: number, total: number) => `Фото ${cur} из ${total}`,
      zoomLow: "Отдалить",
      zoomHigh: "Приблизить",
      zoomLabel: "Масштаб фото",
      skip: "Пропустить фото",
      cancel: "Отмена",
      crop: "Готово",
      hint: "Кадр квадратный: сдвиньте фото пальцем, если нужно",
      acceptAll: (n: number) => `Добавить все сразу (${n}), по центру`,
    },
    orderModal: {
      close: "Закрыть",
      back: "Назад",
      steps: ["Способ", "Адрес и дата", "Контакты"],
      stepAria: (n, name, done) => `Шаг ${n} из 3: ${name}${done ? ", готово" : ""}`,
      closeTitle: "Закрыть форму?",
      closeText: "Адрес и контакты придётся ввести заново. Фото останутся.",
      closeStay: "Продолжить заказ",
      closeLeave: "Закрыть",
      next: "Дальше",
      submit: "Получить бесплатный макет",
      submitting: "Готовим фото",
      uploading: (done, total) => `Загружаем фото: ${done} из ${total}`,
      finishing: "Оформляем заказ",
      sendToTelegram: "Отправить фото в Telegram",
      lei: (n) => `${n} лей`,
      free: "Бесплатно",
      change: "Изменить",
      way: {
        title: "Как получите брелок?",
        postNote: "Если доставка почтой: переводом на карту без комиссии, при оплате на почте ещё 20–30 лей.",
        names: { pickup: "Самовывоз", courier: "Курьер PHOTOBRELOK", posta: "Poșta Moldovei", novapost: "Nova Poshta" },
        hints: {
          pickup: "Bernardazzi 64, 12:00\u2060–\u206021:00",
          courier: "Привезём по Кишинёву",
          posta: "По всей Молдове",
          novapost: "В отделение",
        },
      },
      place: {
        pickupHere: "Забрать здесь, Кишинёв",
        pickupAddress: "ул. A. Bernardazzi 64",
        pickupHours: "12:00 – 21:00",
        pickupDays: "каждый день",
        map: "Открыть на карте",
        address: "Улица, дом, квартира в Кишинёве",
        addressPlaceholder: "ул. Колумна 5, кв. 12",
        addressError: "Напишите улицу и дом",
        city: "Город или село",
        cityPlaceholder: "Бельцы",
        cityError: "Напишите город или село",
        index: "Индекс",
        indexError: "Нужно 4 цифры",
        district: "Район",
        districtPlaceholder: "Единец",
        districtError: "Напишите район",
        street: "Улица и дом, если есть",
        streetPlaceholder: "Пушкина, 10",
        branch: "Отделение №",
        branchError: "Нужен номер",
      },
      when: {
        labels: {
          pickup: "Когда заберёте",
          courier: "Когда привезти",
          posta: "К какой дате нужен",
          novapost: "К какой дате нужен",
        },
        choose: "Выберите дату",
        chooseError: "Выберите дату",
        expired: "Эта дата уже недоступна, выберите другую",
        from: (day) => `Можно с ${day}`,
        pickupHours: "с 12:00 до 21:00",
        earlier: "Раньше",
        later: "Позже",
        closeCalendar: "Закрыть календарь",
        weekdays: ["пн", "вт", "ср", "чт", "пт", "сб", "вс"],
        urgent: "Срочно, на завтра,",
        urgentPrice: "+100 лей",
        urgentHint: "Успеем ли, подтвердим в чате",
        howAria: "Как получите",
        howSelf: "Заберу сам(а)",
        howTaxi: "Пришлите такси",
        taxiAddress: "Адрес в Кишинёве, такси оплачиваете водителю",
      },
      contacts: {
        title: "Куда прислать макет?",
        name: "Имя",
        namePlaceholder: "Анна",
        nameError: "Напишите имя",
        surname: "Фамилия",
        surnamePlaceholder: "Гергич",
        surnameError: "Напишите фамилию",
        phone: "Телефон",
        phoneRequired: "Напишите номер, на него пришлём макет",
        phoneDigits: (n) =>
          `В номере ${n} ${n % 10 === 1 && n !== 11 ? "цифра" : n >= 2 && n <= 4 ? "цифры" : "цифр"}, нужно 8`,
        phoneForeign: "Номер должен быть молдавским, +373",
      },
      pay: {
        title: "Как оплатите?",
        card: "На карту по MIA",
        cardHint: "Без комиссии",
        mail: "На почте",
        mailHint: (fee) => `Комиссия ${fee} лей`,
        cardNote: "Реквизиты для перевода по MIA мы пришлём.",
        mailNote: "Комиссию почта берёт за перевод денег нам.",
        cardSum: (delivery) => `В сумме брелок 250 лей и доставка ${delivery} лей:`,
        mailSum: (delivery, fee) => `В сумме брелок 250, доставка ${delivery}, комиссия ${fee} лей:`,
        totalCard: (sum) => `Всего ${sum}, без комиссии`,
        totalMail: (sum) => `Всего ${sum}, вместе с комиссией`,
        onReceipt: (sum) => `${sum} оплатите при получении`,
        keychain: "Брелок с вашими фото",
        taxi: "Такси",
        taxiPrice: "водителю",
        urgentTomorrow: (day) => `Срочно, завтра, ${day}`,
      },
      consent: {
        label: "Согласен(на) на обработку данных для заказа.",
        link: "Политика конфиденциальности",
        error: "Отметьте согласие, чтобы отправить заказ",
        photoNote: "Отправляя заказ, вы подтверждаете, что можете использовать эти фото и люди на них не против.",
      },
    },
    errors: {
      genericSubmit: "Сбой отправки заказа. Попробуйте ещё раз.",
      unknown: "Неизвестная ошибка",
      uploadFailed: "Не удалось загрузить фото. Попробуйте ещё раз.",
      uploadTimeout: "Загрузка зависла. Проверьте интернет и нажмите ещё раз: уже загруженные фото не пропадут.",
      photoUnreadable: (numbers: string) =>
        `Не удалось прочитать фото ${numbers} на вашем телефоне — мы их убрали. Закройте форму, добавьте эти кадры заново и оформите заказ ещё раз.`,
    },
    thanks: {
      orderAccepted: "Заявка",
      accepted: "принята!",
      orderNumber: "Номер:",
      willContact:
        "В течение 24 часов пришлём готовый макет на номер, который вы указали, — в Telegram или по SMS. Мы на связи с 12:00 до 21:00",
      sameOrderBadge: "В том же заказе",
      todayOnly: "Второй брелок",
      upsellTitle1: "Создайте парный комплект!",
      upsellDiscount: "−40%",
      upsellDescPre: "Добавьте второй такой же брелок со скидкой 40% — всего за",
      upsellDescBold: "150 лей вместо 250 лей",
      upsellDescPost: ". Для пары, подруги или себе. Упакуем вместе.",
      regularPrice: "Обычная цена:",
      discountPrice: "Со скидкой:",
      currency: "лей",
      youSave: "Вы экономите",
      saveAmount: "100 лей",
      adding: "Добавляем...",
      addUpsell: "Да, добавить со скидкой",
      noThanks: "Нет, спасибо",
      upsellErrorGeneric:
        "Не получилось оформить добавление. Попробуйте ещё раз — либо просто скажите об этом при звонке.",
      acceptedTitle: "Отличный выбор!",
      acceptedDescLine1: "Мы добавили второй брелок к вашему заказу.",
      acceptedDescLine2: "Вы сэкономили 100 лей!",
      neutralTitle: "Хорошо, увидимся!",
      neutralExpired:
        "Предложение по второму брелоку больше не активно, но ваша заявка уже у нас в работе.",
      neutralDeclined: "Ваша заявка уже у нас в работе — менеджер пришлёт макет.",
      paymentTitle: "Оплата при получении",
      paymentSub: "Никаких предоплат",
      paymentCardTitle: "Оплата на карту по MIA",
      paymentCardSub: "Реквизиты пришлём, комиссии нет",
      backToSite: "← Вернуться на сайт",
    },
  },
  ro: {
    meta: {
      title: "Breloc din casetă Kodak cu pozele tale | Photobrelok",
      description:
        "6–10 cadre ale tale pe film într-o casetă Kodak. Machetă gratuită în 24 de ore, breloc în 1–2 zile, plata la primire.",
    },
    home: {
      title: "Breloc din casetă Kodak cu pozele tale",
      subtitle:
        "Încarcă de la 6 la 10 poze preferate — le imprimăm pe film și facem un breloc unic",
      priceLine: (price: number) => `${price} lei · Plată la primire`,
      slotHint: "+ poză",
      helperEmpty: "Apasă pe cadru → alege de la 6 la 10 poze",
      helperMore: (n: number) => `Încă ${n} poze până la comandă (minim 6)`,
      helperReady: "Perfect! Minim 6 poze încărcate — poți comanda",
      ctaUpload: "Alege pozele",
      ctaOrder: "Primește macheta gratuită",
      photoCount: (n: number) => `${n}/10 poze`,
      replace: "Înlocuiește",
      remove: "Șterge",
      moveLeft: "Mută la stânga",
      moveRight: "Mută la dreapta",
      photoAlreadyAdded: (n: number) =>
        `Această poză e deja adăugată (cadrul ${n}) — alege alta`,
      photosAlreadyAdded: (list: string) =>
        `Aceste poze sunt deja adăugate (cadrurile ${list}) — au fost sărite`,
      uploadTruncated: (added: number, total: number) =>
        `Adăugate ${added} din ${total} poze — toate sloturile sunt ocupate (maxim 10)`,
      heicFailed: (name: string) => `Nu am putut deschide poza ${name} — fă o captură de ecran sau alege alta`,
      draftRestored: (n: number) => `Ți-am păstrat pozele: ${n}`,
      draftClear: "O iau de la capăt",
      draftLost: (n: number) => `Nu am putut recupera pozele: ${n}. Adaugă-le din nou.`,
    },
    cropper: {
      progress: (cur: number, total: number) => `Poza ${cur} din ${total}`,
      zoomLow: "Mai departe",
      zoomHigh: "Mai aproape",
      zoomLabel: "Mărirea pozei",
      skip: "Sari peste poză",
      cancel: "Anulează",
      crop: "Gata",
      hint: "Cadrul e pătrat: mută poza cu degetul dacă e nevoie",
      acceptAll: (n: number) => `Adaugă-le pe toate (${n}), centrate`,
    },
    orderModal: {
      close: "Închide",
      back: "Înapoi",
      steps: ["Livrare", "Adresă și dată", "Contacte"],
      stepAria: (n, name, done) => `Pasul ${n} din 3: ${name}${done ? ", completat" : ""}`,
      closeTitle: "Închizi formularul?",
      closeText: "Va trebui să introduci din nou adresa și contactele. Pozele rămân.",
      closeStay: "Continuă comanda",
      closeLeave: "Închide",
      next: "Mai departe",
      submit: "Primește macheta gratuită",
      submitting: "Pregătim pozele",
      uploading: (done, total) => `Încărcăm pozele: ${done} din ${total}`,
      finishing: "Trimitem comanda",
      sendToTelegram: "Trimite pozele pe Telegram",
      lei: (n) => `${n} lei`,
      free: "Gratuit",
      change: "Schimbă",
      way: {
        title: "Cum primești brelocul?",
        postNote: "La livrarea prin poștă: transferul pe card e fără comision, plata la poștă costă în plus 20–30 lei.",
        names: { pickup: "Ridicare personală", courier: "Curier PHOTOBRELOK", posta: "Poșta Moldovei", novapost: "Nova Poshta" },
        hints: {
          pickup: "Bernardazzi 64, 12:00\u2060–\u206021:00",
          courier: "Livrăm în Chișinău",
          posta: "În toată Moldova",
          novapost: "La filială",
        },
      },
      place: {
        pickupHere: "Ridici de aici, Chișinău",
        pickupAddress: "str. A. Bernardazzi 64",
        pickupHours: "12:00 – 21:00",
        pickupDays: "în fiecare zi",
        map: "Deschide pe hartă",
        address: "Strada, casa, apartamentul din Chișinău",
        addressPlaceholder: "str. Columna 5, ap. 12",
        addressError: "Scrie strada și numărul casei",
        city: "Oraș sau sat",
        cityPlaceholder: "Bălți",
        cityError: "Scrie orașul sau satul",
        index: "Cod poștal",
        indexError: "Sunt necesare 4 cifre",
        district: "Raion",
        districtPlaceholder: "Edineț",
        districtError: "Scrie raionul",
        street: "Strada și casa, dacă există",
        streetPlaceholder: "Pușkin, 10",
        branch: "Filiala nr.",
        branchError: "Scrie numărul",
      },
      when: {
        labels: {
          pickup: "Când îl ridici",
          courier: "Când îl aducem",
          posta: "Până când ai nevoie de el",
          novapost: "Până când ai nevoie de el",
        },
        choose: "Alege data",
        chooseError: "Alege data",
        expired: "Această dată nu mai este disponibilă, alege alta",
        from: (day) => `Disponibil din ${day}`,
        pickupHours: "între 12:00 și 21:00",
        earlier: "Mai devreme",
        later: "Mai târziu",
        closeCalendar: "Închide calendarul",
        weekdays: ["lu", "ma", "mi", "jo", "vi", "sâ", "du"],
        urgent: "Urgent, pe mâine,",
        urgentPrice: "+100 lei",
        urgentHint: "Confirmăm în chat dacă reușim",
        howAria: "Cum îl primești",
        howSelf: "Îl ridic eu",
        howTaxi: "Trimiteți un taxi",
        taxiAddress: "Adresa din Chișinău, taxiul îl plătești șoferului",
      },
      contacts: {
        title: "Unde trimitem macheta?",
        name: "Prenume",
        namePlaceholder: "Ana",
        nameError: "Scrie prenumele",
        surname: "Nume",
        surnamePlaceholder: "Popescu",
        surnameError: "Scrie numele de familie",
        phone: "Telefon",
        phoneRequired: "Scrie numărul, acolo trimitem macheta",
        phoneDigits: (n) => `Numărul are ${n} ${n === 1 ? "cifră" : "cifre"}, trebuie 8`,
        phoneForeign: "Numărul trebuie să fie din Moldova, +373",
      },
      pay: {
        title: "Cum plătești?",
        card: "Pe card, prin MIA",
        cardHint: "Fără comision",
        mail: "La poștă",
        mailHint: (fee) => `Comision ${fee} lei`,
        cardNote: "Îți trimitem datele pentru transferul prin MIA.",
        mailNote: "Poșta ia comisionul pentru că ne transferă banii.",
        cardSum: (delivery) => `Suma include brelocul, 250 lei, și livrarea, ${delivery} lei:`,
        mailSum: (delivery, fee) => `Suma include brelocul 250, livrarea ${delivery}, comisionul ${fee} lei:`,
        totalCard: (sum) => `Total ${sum}, fără comision`,
        totalMail: (sum) => `Total ${sum}, cu tot cu comision`,
        onReceipt: (sum) => `${sum}, plătești la primire`,
        keychain: "Breloc cu pozele tale",
        taxi: "Taxi",
        taxiPrice: "șoferului",
        urgentTomorrow: (day) => `Urgent, mâine, ${day}`,
      },
      consent: {
        label: "Sunt de acord cu prelucrarea datelor pentru comandă.",
        link: "Politica de confidențialitate",
        error: "Bifează acordul ca să trimiți comanda",
        photoNote: "Trimițând comanda, confirmi că poți folosi aceste poze și că persoanele din ele sunt de acord.",
      },
    },
    errors: {
      genericSubmit: "Comanda nu a putut fi trimisă. Încearcă din nou.",
      unknown: "Eroare necunoscută",
      uploadFailed: "Nu s-a putut încărca poza. Încearcă din nou.",
      uploadTimeout: "Încărcarea s-a blocat. Verifică internetul și încearcă din nou: pozele deja încărcate nu se pierd.",
      photoUnreadable: (numbers: string) =>
        `Nu am putut citi pozele ${numbers} de pe telefon — le-am scos. Închide formularul, adaugă-le din nou și trimite comanda încă o dată.`,
    },
    thanks: {
      orderAccepted: "Cererea",
      accepted: "a fost primită!",
      orderNumber: "Numărul:",
      willContact:
        "În decurs de 24 de ore îți trimitem macheta pe numărul indicat — pe Telegram sau SMS. Suntem online între 12:00 și 21:00",
      sameOrderBadge: "În aceeași comandă",
      todayOnly: "Al doilea breloc",
      upsellTitle1: "Creează un set pentru cuplu!",
      upsellDiscount: "−40%",
      upsellDescPre: "Adaugă un al doilea breloc la fel cu 40% reducere — doar",
      upsellDescBold: "150 lei în loc de 250 lei",
      upsellDescPost: ". Pentru voi doi, o prietenă sau pentru tine. Le împachetăm împreună.",
      regularPrice: "Preț obișnuit:",
      discountPrice: "Cu reducere:",
      currency: "lei",
      youSave: "Economisești",
      saveAmount: "100 lei",
      adding: "Se adaugă...",
      addUpsell: "Da, adaugă cu reducere",
      noThanks: "Nu, mulțumesc",
      upsellErrorGeneric:
        "Adăugarea nu a reușit. Încearcă din nou — sau spune-ne la telefon.",
      acceptedTitle: "Alegere excelentă!",
      acceptedDescLine1: "Am adăugat al doilea breloc la comanda ta.",
      acceptedDescLine2: "Ai economisit 100 lei!",
      neutralTitle: "Bine, pe curând!",
      neutralExpired:
        "Oferta pentru al doilea breloc nu mai e activă, dar cererea ta e deja în lucru.",
      neutralDeclined: "Cererea ta e deja în lucru — managerul îți trimite macheta.",
      paymentTitle: "Plată la primire",
      paymentSub: "Fără avans",
      paymentCardTitle: "Plata pe card, prin MIA",
      paymentCardSub: "Îți trimitem datele, fără comision",
      backToSite: "← Înapoi la site",
    },
  },
};
