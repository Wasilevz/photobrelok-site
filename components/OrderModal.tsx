import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Clock, MapPin } from 'lucide-react';
import { useLanguage } from "@/context/LanguageContext";
import { DeliveryMethod } from "@/lib/i18n";
import WantedDatePicker, { type FormMethod, type WantedValue } from "@/components/WantedDatePicker";
import { earliestDate, isPostMethod } from "@/lib/delivery-dates";
import { cityKind } from "@/lib/md-districts";
import { formatMdPhone, normalizeMdPhone } from "@/lib/phone";

export interface DeliveryData {
  method: DeliveryMethod;
  surname?: string;
  postalCode?: string;
  street?: string;
  city?: string;
  district?: string;
  novaPostBranch?: string;
  address?: string;
}

export interface UploadProgress {
  uploaded: number;
  total: number;
  stage: 'uploading' | 'finishing';
}

interface OrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; phone: string; delivery: DeliveryData; marketingConsent: boolean; second: boolean; website: string; wantedDate: string; urgent: boolean }) => void;
  isSubmitting: boolean;
  uploadProgress?: UploadProgress | null;
  /** Ошибка отправки. Показывается внутри формы: окно поверх страницы закрывает всё, что вне его. */
  submitError?: string | null;
  /** Ссылка «написать в Telegram», если отправить с сайта не вышло. */
  telegramFallback?: string | null;
  onDismissError?: () => void;
  onTelegramClick?: () => void;
}

type FieldKey = 'name' | 'phone' | 'surname' | 'postalCode' | 'city' | 'district' | 'novaPostBranch' | 'courierAddress' | 'when' | 'taxiAddress' | 'consent';
type Errors = Partial<Record<FieldKey, string>>;

// Порядок совпадает с порядком полей на экране: фокус уходит на первое с ошибкой
const FIELD_ORDER: FieldKey[] = ['name', 'phone', 'surname', 'postalCode', 'city', 'district', 'novaPostBranch', 'courierAddress', 'when', 'taxiAddress', 'consent'];
const FIELD_ID: Record<FieldKey, string> = {
  name: 'customer-name',
  phone: 'customer-phone',
  surname: 'surname',
  postalCode: 'postal-code',
  district: 'district',
  city: 'city',
  novaPostBranch: 'novapost-branch',
  when: 'wanted-date',
  courierAddress: 'courier-address',
  taxiAddress: 'taxi-address',
  consent: 'consent-data',
};

const inputBase =
  'w-full bg-white border rounded-lg px-4 py-3 text-base text-[#191715] min-h-[48px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#191715]';
const inputClass = (invalid: boolean) =>
  `${inputBase} ${invalid ? 'border-[#B42318] border-2' : 'border-[#D9D0BF]'}`;

const fieldLabel = 'block text-[#3D3832] text-sm mb-1 p-0';
const sectionTitle = 'block text-[#191715] text-base font-bold mb-2 p-0';
const methodTileClass =
  'px-3 py-2.5 rounded-xl border-2 transition-colors flex flex-col justify-between gap-1 min-w-0 min-h-[60px] cursor-pointer border-[#D9D0BF] bg-white hover:border-[#191715] has-[:checked]:border-[#191715] has-[:checked]:bg-[#FFC400]/35 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#191715]';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-[#B42318] text-sm mt-1 flex gap-1.5">
      <span aria-hidden="true">⚠</span>
      <span>{message}</span>
    </p>
  );
}

export default function OrderModal({ isOpen, onClose, onSubmit, isSubmitting, uploadProgress, submitError, telegramFallback, onDismissError, onTelegramClick }: OrderModalProps) {
  const { dict, lang } = useLanguage();
  const d = dict.orderModal.delivery;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  // Самовывоз по умолчанию — форма не требует адреса, конверсия выше
  const [method, setMethodState] = useState<FormMethod>('pickup');
  const [surname, setSurname] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [novaPostBranch, setNovaPostBranch] = useState('');

  // Желаемая дата; при срочном самовывозе — как получит: сам или такси. Адрес общий у курьера и такси
  const [when, setWhen] = useState<WantedValue | null>(null);
  const [urgentHow, setUrgentHow] = useState<'self' | 'taxi'>('self');
  const [address, setAddress] = useState('');

  const [dataConsent, setDataConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  // Второй такой же брелок со скидкой: по умолчанию выключено
  const [second, setSecond] = useState(false);

  const [errors, setErrors] = useState<Errors>({});
  const [website, setWebsite] = useState(''); // honeypot

  const dialogRef = useRef<HTMLDialogElement>(null);
  const submitErrorRef = useRef<HTMLDivElement>(null);

  // Ошибка отправки появилась — прокручиваем к ней: форма длинная, кнопка и ошибка могут быть ниже экрана
  useEffect(() => {
    if (submitError) submitErrorRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [submitError]);

  const isDirty =
    name.trim() !== '' || phone.trim() !== '' || surname !== '' || postalCode !== '' ||
    street !== '' || city !== '' || district !== '' || novaPostBranch !== '' ||
    when !== null || address !== '' ||
    dataConsent || marketingConsent || second;

  // Закрытие: не во время отправки; если что-то введено — спрашиваем, чтобы не потерять данные
  const requestClose = () => {
    if (isSubmitting) return;
    if (isDirty && !window.confirm(dict.orderModal.unsavedConfirm)) return;
    onClose();
  };
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    // showModal(): нативная ловушка фокуса, inert-фон, Escape и возврат на активный элемент
    if (!dialog.open) dialog.showModal();
    // Фокус на заголовок диалога (на мобильных не открываем клавиатуру автоматически)
    const title = dialog.querySelector<HTMLElement>('#order-modal-title');
    title?.focus();

    const onCancel = (e: Event) => {
      e.preventDefault(); // Escape: решаем сами, чтобы не потерять введённое
      requestCloseRef.current();
    };
    dialog.addEventListener('cancel', onCancel);

    // Фон не должен прокручиваться под модалкой — иначе тапы «промахиваются» мимо полей
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      if (dialog.open) dialog.close();
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const clearError = (key: FieldKey) =>
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const w = dict.orderModal.when;

  // Смена способа: срочность — у самовывоза и курьера, дата не может стать раньше ближайшей для нового способа
  const setMethod = (next: FormMethod) => {
    setMethodState(next);
    if (when && ((isPostMethod(next) && when.urgent) || (!when.urgent && when.date < earliestDate(next, new Date())))) {
      setWhen(null);
    }
    if (next !== 'pickup') setUrgentHow('self');
  };

  const phoneProblem = (value: string): string | undefined => {
    const check = normalizeMdPhone(value);
    if (check.ok) return undefined;
    if (check.reason === 'empty') return dict.orderModal.phoneRequired;
    if (check.reason === 'foreign') return w.phoneForeign;
    return w.phoneDigits(check.count);
  };

  const isTaxi = method === 'pickup' && !!when?.urgent && urgentHow === 'taxi';

  // Райцентры и муниципии: район называется как город, отдельное поле не нужно. Для остальных поле появляется
  // во время ввода города, а не после ухода с него: иначе форма сдвигается под пальцем и нажатие ниже теряется.
  const kind = cityKind(city);
  const isCenter = kind === 'center';
  const showDistrict = kind === 'other' || (kind === 'maybe' && (district !== '' || !!errors.district));

  const validate = (): Errors => {
    const next: Errors = {};
    if (!name.trim()) next.name = dict.orderModal.nameError;
    const pp = phoneProblem(phone);
    if (pp) next.phone = pp;
    if (method === 'posta') {
      if (!surname.trim()) next.surname = d.fieldRequired;
      if (!postalCode.trim()) next.postalCode = d.fieldRequired;
      else if (!/^\d{4}$/.test(postalCode.trim())) next.postalCode = w.postalCodeError;
      if (!city.trim()) next.city = d.fieldRequired;
      else if (!isCenter && !district.trim()) next.district = d.fieldRequired;
    }
    if (method === 'novapost') {
      if (!city.trim()) next.city = d.fieldRequired;
      if (!novaPostBranch.trim()) next.novaPostBranch = d.fieldRequired;
    }
    if (method === 'courier' && !address.trim()) next.courierAddress = d.fieldRequired;
    if (!when) next.when = w.chooseDate;
    if (isTaxi && !address.trim()) next.taxiAddress = d.fieldRequired;
    if (!dataConsent) next.consent = dict.orderModal.consent.requiredHint;
    return next;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const found = validate();
    setErrors(found);
    const first = FIELD_ORDER.find((k) => found[k]);
    if (first) {
      // Фокус на первое поле с ошибкой: скринридер прочитает её через aria-describedby
      const el = document.getElementById(FIELD_ID[first]);
      el?.focus();
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const delivery: DeliveryData =
      method === 'posta'
        ? { method, surname: surname.trim(), postalCode: postalCode.trim(), street: street.trim(), city: city.trim(), district: (isCenter ? city : district).trim() }
        : method === 'novapost'
          ? { method, city: city.trim(), novaPostBranch: novaPostBranch.trim() }
          : method === 'courier'
            ? { method, address: address.trim() }
            : isTaxi
              ? { method: 'taxi', address: address.trim() }
              : { method };

    const fullName = method === 'posta' && surname.trim()
      ? `${name.trim()} ${surname.trim()}`
      : name.trim();

    const phoneCheck = normalizeMdPhone(phone);
    const fullPhone = phoneCheck.ok ? formatMdPhone(phoneCheck.digits) : phone.trim();
    onSubmit({ name: fullName, phone: fullPhone, delivery, marketingConsent, second, website, wantedDate: when!.date, urgent: when!.urgent });
  };

  const smallInput = (key: FieldKey) => inputClass(!!errors[key]);
  const describedBy = (key: FieldKey) => (errors[key] ? `${FIELD_ID[key]}-err` : undefined);

  // Одно поле на оба способа почты: введённый город не теряется при переключении
  const cityField = (
    <div>
      <label htmlFor="city" className={fieldLabel}>{d.cityLabel}</label>
      <input
        id="city"
        name="f_ct"
        autoComplete="off"
        enterKeyHint="next"
        type="text"
        required
        value={city}
        onChange={(e) => { setCity(e.target.value); clearError('city'); }}
        aria-invalid={!!errors.city}
        aria-describedby={describedBy('city')}
        placeholder={d.cityPlaceholder}
        className={smallInput('city')}
      />
      <FieldError id="city-err" message={errors.city} />
    </div>
  );

  const addressField = (key: 'courierAddress' | 'taxiAddress', label: string) => (
    <div>
      <label htmlFor={FIELD_ID[key]} className={fieldLabel}>{label}</label>
      <input
        id={FIELD_ID[key]}
        name="f_ta"
        autoComplete="off"
        enterKeyHint="done"
        type="text"
        required
        maxLength={150}
        value={address}
        onChange={(e) => { setAddress(e.target.value); clearError(key); }}
        aria-invalid={!!errors[key]}
        aria-describedby={describedBy(key)}
        placeholder={w.addressPlaceholder}
        className={smallInput(key)}
      />
      <FieldError id={`${FIELD_ID[key]}-err`} message={errors[key]} />
    </div>
  );

  const methods: { value: FormMethod; label: string; price: string }[] = [
    { value: 'pickup', label: d.pickup, price: d.pickupPrice },
    { value: 'courier', label: d.courier, price: d.courierPrice },
    { value: 'posta', label: d.posta, price: d.postaPrice },
    { value: 'novapost', label: d.novapost, price: d.novapostPrice },
  ];

  const progressText =
    uploadProgress?.stage === 'finishing'
      ? (lang === 'ru' ? 'Оформляем заказ...' : 'Finalizăm comanda...')
      : uploadProgress && uploadProgress.total > 0
        ? (lang === 'ru'
            ? `Загрузка фото: ${uploadProgress.uploaded} из ${uploadProgress.total}`
            : `Se încarcă pozele: ${uploadProgress.uploaded} din ${uploadProgress.total}`)
        : (lang === 'ru' ? 'Подготовка к отправке...' : 'Pregătire pentru trimitere...');

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="order-modal-title"
      className="order-dialog m-auto w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] max-w-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl border-2 border-[#191715] bg-[#FFFDF8] p-5 sm:p-8 text-[#191715] shadow-2xl backdrop:bg-[#191715]/70"
    >
      <button
        type="button"
        onClick={requestClose}
        className="absolute top-3 right-3 text-[#5C564E] hover:text-[#191715] text-xl font-bold w-11 h-11 flex items-center justify-center rounded-full hover:bg-[#F5F1E8] transition-colors focus-visible:outline-3 focus-visible:outline-[#191715]"
        aria-label={dict.orderModal.close}
      >
        <span aria-hidden="true">✕</span>
      </button>

      <h2 id="order-modal-title" tabIndex={-1} className="text-[1.35rem] leading-tight font-bold text-[#191715] mb-1 pr-10 outline-none">{dict.orderModal.title}</h2>
      <p className="text-[#5C564E] mb-5 text-sm">{dict.orderModal.subtitle}</p>

      {/* noValidate: все проверки и тексты ошибок — наши, на языке интерфейса */}
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        {/* Honeypot от ботов: скрыт от людей, скринридеров и автозаполнения */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          {/* Имя поля без смысла для автозаполнения: «website» браузеры заполняли у живых клиентов */}
          <input type="text" name="hp_x7q" id="hp_x7q" tabIndex={-1} autoComplete="new-password" data-lpignore="true" data-1p-ignore value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="customer-name" className={fieldLabel}>{dict.orderModal.nameLabel}</label>
            <input
              id="customer-name"
              name="f_cn"
              autoComplete="off"
              enterKeyHint="next"
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => { setName(e.target.value); clearError('name'); }}
              aria-invalid={!!errors.name}
              aria-describedby={describedBy('name')}
              className={inputClass(!!errors.name)}
              placeholder={dict.orderModal.namePlaceholder}
            />
            <FieldError id="customer-name-err" message={errors.name} />
          </div>

          <div>
            <label htmlFor="customer-phone" className={fieldLabel}>{dict.orderModal.phoneLabel}</label>
            <div className="flex items-stretch">
              <span aria-hidden="true" className="flex items-center px-3 rounded-l-lg border border-r-0 border-[#D9D0BF] bg-[#F5F1E8] text-base text-[#3D3832] font-medium">+373</span>
              <input
                id="customer-phone"
                name="f_cp"
                autoComplete="off"
                inputMode="tel"
                enterKeyHint="next"
                type="tel"
                required
                maxLength={20}
                value={phone}
                onChange={(e) => { setPhone(e.target.value); clearError('phone'); }}
                onBlur={() => {
                  if (phone.trim()) setErrors((prev) => ({ ...prev, phone: phoneProblem(phone) }));
                }}
                aria-invalid={!!errors.phone}
                aria-describedby={describedBy('phone')}
                aria-label={`${dict.orderModal.phoneLabel} +373`}
                className={`${inputClass(!!errors.phone)} rounded-l-none`}
                placeholder={dict.orderModal.phonePlaceholder}
              />
            </div>
            <FieldError id="customer-phone-err" message={errors.phone} />
          </div>
        </div>

        {/* Способ получения: настоящие радиокнопки в fieldset. Плитки стоят на месте, детали выбранного — всегда под ними */}
        <fieldset className="min-w-0 border-0 p-0 m-0">
          <legend className={sectionTitle}>{d.label}</legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {methods.map((m) => (
              <label key={m.value} className={methodTileClass}>
                <input type="radio" name="delivery-method" value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} className="sr-only" />
                <span className="text-[#191715] font-semibold text-[0.9375rem] leading-tight">{m.label}</span>
                <span className={`text-sm ${m.value === 'pickup' ? 'text-[#067647] font-semibold' : 'text-[#5C564E]'}`}>{m.price}</span>
              </label>
            ))}
          </div>

          {method === 'pickup' && (
            <div className="pb-panel-in mt-3 rounded-xl bg-[#F5F1E8] px-4 py-3.5 flex flex-col gap-2.5 text-[#191715]">
              <p className="flex items-start gap-2.5 text-[1.0625rem] font-bold leading-snug">
                <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                {d.pickupAddress}
              </p>
              <p className="flex items-start gap-2.5 text-[1.0625rem] font-bold leading-snug">
                <Clock aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                {d.pickupHours}
              </p>
            </div>
          )}

          {method === 'courier' && (
            <div className="pb-panel-in mt-3">{addressField('courierAddress', d.courierAddressLabel)}</div>
          )}

          {method === 'posta' && (
            <div className="pb-panel-in mt-3 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="surname" className={fieldLabel}>{d.surnameLabel}</label>
                <input
                  id="surname"
                  name="f_sn"
                  autoComplete="off"
                  enterKeyHint="next"
                  type="text"
                  required
                  value={surname}
                  onChange={(e) => { setSurname(e.target.value); clearError('surname'); }}
                  aria-invalid={!!errors.surname}
                  aria-describedby={describedBy('surname')}
                  placeholder={d.surnamePlaceholder}
                  className={smallInput('surname')}
                />
                <FieldError id="surname-err" message={errors.surname} />
              </div>
              <div>
                <label htmlFor="postal-code" className={fieldLabel}>{d.postalCodeLabel}</label>
                <div className="flex items-stretch">
                  <span aria-hidden="true" className="flex items-center px-2.5 rounded-l-lg border border-r-0 border-[#D9D0BF] bg-[#F5F1E8] text-base text-[#3D3832] font-medium">MD-</span>
                  <input
                    id="postal-code"
                    name="f_pc"
                    autoComplete="off"
                    inputMode="numeric"
                    maxLength={4}
                    enterKeyHint="next"
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => { setPostalCode(e.target.value.replace(/\D/g, '').slice(0, 4)); clearError('postalCode'); }}
                    aria-invalid={!!errors.postalCode}
                    aria-describedby={describedBy('postalCode')}
                    placeholder={d.postalCodePlaceholder}
                    className={`${smallInput('postalCode')} rounded-l-none`}
                  />
                </div>
                <FieldError id="postal-code-err" message={errors.postalCode} />
              </div>
              {cityField}
              <div>
                <label htmlFor="street" className={fieldLabel}>{d.streetLabel}</label>
                <input
                  id="street"
                  name="f_st"
                  autoComplete="off"
                  enterKeyHint="next"
                  type="text"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder={d.streetPlaceholder}
                  className={inputClass(false)}
                />
              </div>
              {/* Район спрашиваем только у сёл и небольших городов: для райцентров он известен из города */}
              {showDistrict && (
                <div className="pb-panel-in col-span-2">
                  <label htmlFor="district" className={fieldLabel}>{d.districtLabel}</label>
                  <input
                    id="district"
                    name="f_ds"
                    autoComplete="off"
                    enterKeyHint="done"
                    type="text"
                    required
                    maxLength={80}
                    value={district}
                    onChange={(e) => { setDistrict(e.target.value); clearError('district'); }}
                    aria-invalid={!!errors.district}
                    aria-describedby={describedBy('district')}
                    placeholder={d.districtPlaceholder}
                    className={smallInput('district')}
                  />
                  <FieldError id="district-err" message={errors.district} />
                </div>
              )}
            </div>
          )}

          {method === 'novapost' && (
            <div className="pb-panel-in mt-3 grid grid-cols-2 gap-3">
              {cityField}
              <div>
                <label htmlFor="novapost-branch" className={fieldLabel}>{d.branchLabel}</label>
                <input
                  id="novapost-branch"
                  name="f_nb"
                  autoComplete="off"
                  inputMode="numeric"
                  enterKeyHint="done"
                  type="text"
                  required
                  value={novaPostBranch}
                  onChange={(e) => { setNovaPostBranch(e.target.value); clearError('novaPostBranch'); }}
                  aria-invalid={!!errors.novaPostBranch}
                  aria-describedby={describedBy('novaPostBranch')}
                  placeholder={d.branchPlaceholder}
                  className={smallInput('novaPostBranch')}
                />
                <FieldError id="novapost-branch-err" message={errors.novaPostBranch} />
              </div>
            </div>
          )}
        </fieldset>

        <div className="flex flex-col gap-3">
          <WantedDatePicker
            key={method}
            id={FIELD_ID.when}
            method={method}
            value={when}
            onChange={(v) => { setWhen(v); clearError('when'); if (!v?.urgent) setUrgentHow('self'); }}
            error={errors.when}
          />

          {method === 'pickup' && when?.urgent && (
            <fieldset className="pb-panel-in min-w-0 border-0 p-0 m-0">
              <legend className={fieldLabel}>{w.howTitle}</legend>
              <div className="grid grid-cols-2 gap-2">
                <label className={methodTileClass}>
                  <input type="radio" name="f_how" value="self" checked={urgentHow === 'self'} onChange={() => setUrgentHow('self')} className="sr-only" />
                  <span className="text-[#191715] font-semibold text-[0.9375rem] leading-tight">{w.howSelf}</span>
                </label>
                <label className={methodTileClass}>
                  <input type="radio" name="f_how" value="taxi" checked={urgentHow === 'taxi'} onChange={() => setUrgentHow('taxi')} className="sr-only" />
                  <span className="text-[#191715] font-semibold text-[0.9375rem] leading-tight">{w.howTaxi}</span>
                  <span className="text-xs text-[#5C564E]">{w.howTaxiHint}</span>
                </label>
              </div>
              {urgentHow === 'taxi' && <div className="pb-panel-in mt-3">{addressField('taxiAddress', w.addressLabel)}</div>}
            </fieldset>
          )}
        </div>

        <label className="flex items-center gap-3 cursor-pointer min-h-[48px] rounded-xl border-2 border-[#D9D0BF] bg-white px-3 py-2.5 has-[:checked]:border-[#191715] has-[:checked]:bg-[#FFC400]/25">
          <input
            id="second-keychain"
            type="checkbox"
            checked={second}
            onChange={(e) => setSecond(e.target.checked)}
            className="size-6 shrink-0 accent-[#191715] cursor-pointer"
          />
          <span className="min-w-0 flex-1 text-[#191715]">
            <span className="block text-[0.9375rem] font-semibold leading-tight">{dict.orderModal.secondLabel}</span>
            <span className="mt-0.5 block text-xs text-[#5C564E]">{dict.orderModal.secondHint}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-[0.9375rem] font-semibold leading-tight">{dict.orderModal.secondPrice}</span>
            <span className="mt-0.5 block text-xs font-semibold text-[#067647]">−40%</span>
          </span>
        </label>

        <fieldset className="min-w-0 border-0 p-0 m-0">
          <legend className="sr-only">{lang === 'ru' ? 'Согласия' : 'Acorduri'}</legend>
          <div className="flex items-start gap-3 py-2">
            <input
              id="consent-data"
              type="checkbox"
              required
              checked={dataConsent}
              onChange={(e) => { setDataConsent(e.target.checked); clearError('consent'); }}
              aria-invalid={!!errors.consent && !dataConsent}
              aria-describedby={errors.consent ? 'consent-err' : undefined}
              className="size-6 shrink-0 accent-[#191715] cursor-pointer"
            />
            <span className="text-sm leading-normal text-[#3D3832]">
              <label htmlFor="consent-data" className="cursor-pointer">{dict.orderModal.consent.dataLabel}</label>{' '}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#191715] underline underline-offset-2 hover:text-[#5C564E]"
              >
                {dict.orderModal.consent.dataLink}
              </Link>
            </span>
          </div>
          <FieldError id="consent-err" message={errors.consent} />

          <label className="flex items-start gap-3 cursor-pointer py-2">
            <input
              type="checkbox"
              checked={marketingConsent}
              onChange={(e) => setMarketingConsent(e.target.checked)}
              className="size-6 shrink-0 accent-[#191715] cursor-pointer"
            />
            <span className="pt-0.5 text-sm leading-normal text-[#5C564E]">
              {dict.orderModal.consent.marketingLabel}
            </span>
          </label>
        </fieldset>

        {isSubmitting && (
          <div role="status" aria-live="polite" className="mt-2 p-4 rounded-xl bg-[#F5F1E8] border-2 border-[#191715] flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-sm font-bold text-[#191715]">
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block size-3.5 rounded-full border-2 border-[#191715] border-t-transparent animate-spin" />
                {progressText}
              </span>
              <span className="text-sm font-bold tabular-nums">
                {uploadProgress && uploadProgress.total > 0
                  ? uploadProgress.stage === 'finishing'
                    ? '100%'
                    : `${Math.min(95, Math.round((uploadProgress.uploaded / uploadProgress.total) * 100))}%`
                  : '...'}
              </span>
            </div>
            <div aria-hidden="true" className="w-full h-3 bg-white rounded-full overflow-hidden border border-[#D9D0BF] p-0.5">
              <div
                className="h-full bg-[#FFC400] rounded-full transition-all duration-300 ease-out"
                style={{
                  width: `${
                    uploadProgress && uploadProgress.total > 0
                      ? uploadProgress.stage === 'finishing'
                        ? 100
                        : Math.max(8, Math.min(95, Math.round((uploadProgress.uploaded / uploadProgress.total) * 100)))
                      : 15
                  }%`,
                }}
              />
            </div>
            <p className="text-xs text-[#5C564E] text-center leading-tight">
              {lang === 'ru'
                ? 'Пожалуйста, не закрывайте вкладку — идёт загрузка фото'
                : 'Nu închide pagina — se încarcă pozele'}
            </p>
          </div>
        )}

        {submitError && !isSubmitting && (
          <div ref={submitErrorRef} role="alert" className="mt-2 rounded-xl border-2 border-[#B42318] bg-[#FEF3F2] p-4 text-[#7A271A] flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <span className="text-sm font-semibold leading-snug">{submitError}</span>
              {onDismissError && (
                <button
                  type="button"
                  onClick={onDismissError}
                  className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center text-lg font-bold"
                  aria-label={dict.orderModal.close}
                >
                  <span aria-hidden="true">✕</span>
                </button>
              )}
            </div>
            {telegramFallback && (
              <a
                href={telegramFallback}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onTelegramClick}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-[#B42318] bg-white px-4 text-sm font-bold text-[#B42318]"
              >
                {lang === 'ru' ? 'Отправить фото в Telegram' : 'Trimite pozele pe Telegram'}
              </a>
            )}
          </div>
        )}

        {/* Не disabled при невалидной форме: человек видит, чего не хватает, после нажатия.
            Во время отправки блокируем повтор через aria-disabled, фокус при этом не теряется. */}
        <button
          type="submit"
          aria-disabled={isSubmitting}
          className={`w-full py-4 rounded-xl font-bold text-lg transition-all min-h-[52px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#191715] ${
            isSubmitting
              ? "bg-[#E8E0D0] text-[#5C564E] cursor-not-allowed"
              : "bg-[#FFC400] text-[#191715] hover:bg-[#E6B000] border-2 border-[#191715] active:scale-[0.98] shadow-lg shadow-[#FFC400]/35"
          }`}
        >
          {isSubmitting ? (
            <span className="inline-flex items-center justify-center gap-2">
              <span aria-hidden="true" className="inline-block size-4 rounded-full border-2 border-[#5C564E] border-t-transparent animate-spin" />
              {uploadProgress?.stage === 'finishing'
                ? (lang === 'ru' ? 'Оформляем...' : 'Finalizăm...')
                : uploadProgress && uploadProgress.total > 0
                  ? (lang === 'ru'
                      ? `Загружено ${uploadProgress.uploaded} из ${uploadProgress.total}`
                      : `Încărcat ${uploadProgress.uploaded} din ${uploadProgress.total}`)
                  : dict.orderModal.submitting}
            </span>
          ) : (
            dict.orderModal.submit
          )}
        </button>
        <div className="-mt-3 flex flex-col gap-1.5 text-center text-xs text-[#5C564E]">
          <p className="text-sm font-medium text-[#3D3832]">
            {lang === "ru" ? "Оплата при получении, без предоплат" : "Plata la primire, fără avans"}
          </p>
          <p>{dict.orderModal.consent.photoNote}</p>
        </div>
      </form>
    </dialog>
  );
}
