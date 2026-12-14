/* SalonBook customer booking flow - API-backed implementation for HV01-HV13, HV15-HV16.
 * Cart/sessionStorage is draft-only. Database/API owns service prices, availability,
 * voucher usage, Booking status, Payment status and expires_at.
 */
(function (window, document) {
  'use strict';

  const API = window.API;
  const DRAFT_KEY = 'salonbook_pending_booking';
  const CONTACT_KEY = 'salonbook_booking_customer_v2';
  const RESULT_KEY = 'salonbook_booking_result_v2';
  const $ = id => document.getElementById(id);
  const money = value => `${Number(value || 0).toLocaleString('vi-VN')} ₫`;
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  };
  const read = key => {
    try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (_) { return null; }
  };
  const write = (key, value) => {
    try { sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; }
  };
  const setText = (id, value) => {
    const el = $(id);
    if (el) el.textContent = String(value ?? '—');
  };
  const setError = (id, message) => {
    const el = $(id) || (id !== 'booking-gate' ? $('booking-gate') : null);
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
  };
  const wait = ms => new Promise(resolve => window.setTimeout(resolve, ms));
  const dateLabel = iso => /^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))
    ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—';

  function requireApi() {
    if (API) return true;
    const message = 'Không tải được API Client. Hãy tải lại trang hoặc liên hệ nhóm kỹ thuật.';
    setError('booking-gate', message);
    setError('bk-customer-error', message);
    setError('bk-review-error', message);
    return false;
  }

  function salonIdFromPage() {
    const params = new URLSearchParams(location.search);
    return params.get('salonId') || params.get('salon_id') || params.get('id') ||
      read(DRAFT_KEY)?.salonId || '';
  }

  function draftData() {
    const draft = read(DRAFT_KEY);
    if (!draft) return null;
    const serviceIds = Array.isArray(draft.serviceIds)
      ? [...new Set(draft.serviceIds.map(String))]
      : [];
    const selection = (Array.isArray(draft.selections) ? draft.selections : [])
      .find(item => item && item.stylistId && item.date && item.time) ||
      (Array.isArray(draft.selections) ? draft.selections[0] : null) || {};
    return {
      salonId: String(draft.salonId || salonIdFromPage()),
      serviceIds,
      stylistId: String(selection.stylistId || ''),
      date: String(selection.date || ''),
      time: String(selection.time || ''),
      source: draft.source || 'booking-form'
    };
  }

  async function fetchSalon(salonId) {
    if (!salonId) throw new Error('Thiếu mã salon. Vui lòng quay lại trang chi tiết salon.');
    const response = await API.get('/booking', { salon_id: salonId });
    const salon = response?.salon;
    if (!salon) throw new Error('Máy chủ không trả về thông tin salon.');
    const services = Array.isArray(salon.services) ? salon.services : [];
    const stylists = Array.isArray(salon.stylists) ? salon.stylists : [];
    return {
      ...salon,
      id: salon.id,
      servicesList: services,
      stylists: stylists.map(stylist => ({
        ...stylist,
        availableHours: Array.isArray(stylist.available_hours) ? stylist.available_hours : []
      }))
    };
  }

  function getSelectedServiceIds(form) {
    return [...form.querySelectorAll('input[name="service"]:checked')].map(input => String(input.value));
  }

  function selectedStylistId(form) {
    return String(form.querySelector('input[name="stylist"]:checked')?.value || '');
  }

  function makeSummary(salon, services, appointment, pricing = null, contact = null) {
    const first = salon || {};
    const stylist = (first.stylists || []).find(s => String(s.id) === String(appointment?.stylistId)) || null;
    const original = pricing?.original_price ?? services.reduce((sum, service) => sum + Number(service.price || 0), 0);
    const total = pricing?.final_price ?? original;
    const discount = pricing?.discount_amount ?? 0;

    if ($('bk-salon-image')) {
      $('bk-salon-image').src = first.image || first.image_url || 'images/salonbook-mark.png';
      $('bk-salon-image').alt = first.name || 'Salon';
    }
    setText('bk-salon-name', first.name || 'Salon');
    setText('bk-salon-address', first.address || '');
    setText('bk-service-summary', services.map(s => `${s.name} · ${money(s.price)}`).join('\n') || 'Chưa chọn dịch vụ');
    setText('bk-total', money(total));
    setText('bk-stylist', stylist?.name || '—');
    setText('bk-date', dateLabel(appointment?.date));
    setText('bk-time', appointment?.time || '—');
    setText('bk-voucher-code', contact?.voucher_code || '—');
    setText('bk-discount', money(discount));
    setText('bk-payment-method-label',
      contact?.payment_method === 'vnpay' ? 'VNPAY Sandbox' : contact?.payment_method === 'cash' ? 'Tiền mặt tại salon' : '—');
    setText('bk-payment-status-label', contact?.payment_status || 'Chưa thanh toán');
    setText('bk-expires-at', contact?.expires_at ? new Date(contact.expires_at).toLocaleString('vi-VN') : 'Chưa giữ slot');
    return { original, total, discount };
  }

  function renderSelectOptions(root, rows, kind, selectedIds) {
    if (!root) return;
    root.replaceChildren();
    rows.forEach(row => {
      const label = document.createElement('label');
      label.className = kind === 'service' ? 'booking-check-option' : 'booking-radio-option';
      const input = document.createElement('input');
      input.type = kind === 'service' ? 'checkbox' : 'radio';
      input.name = kind;
      input.value = String(row.id);
      if (kind === 'service') input.checked = selectedIds.includes(String(row.id));
      else input.checked = String(row.id) === String(selectedIds[0] || '');
      const caption = document.createElement('span');
      caption.className = 'booking-option-label';
      caption.textContent = row.name || `#${row.id}`;
      const detail = document.createElement('small');
      detail.textContent = kind === 'service'
        ? `${Number(row.duration || 0)} phút`
        : `${Number(row.experience_years || 0)} năm kinh nghiệm`;
      caption.append(document.createElement('br'), detail);
      label.append(input, caption);
      if (kind === 'service') {
        const price = document.createElement('span');
        price.className = 'booking-option-price';
        price.textContent = money(row.price);
        label.append(price);
      }
      root.append(label);
    });
  }

  async function loadAvailableSlots(salon, serviceIds, stylistId, date, chosenTime, render) {
    const root = $('bk-time-options');
    if (!root || !render) return '';
    root.replaceChildren();

    if (!serviceIds.length || !stylistId || !date) {
      root.textContent = 'Chọn dịch vụ, chuyên viên và ngày để xem giờ còn trống.';
      return '';
    }

    const sequence = ++loadAvailableSlots.sequence;
    root.textContent = 'Đang kiểm tra khung giờ trên hệ thống...';
    try {
      const response = await API.get('/booking/available-slots', {
        salon_id: salon.id,
        stylist_id: stylistId,
        date,
        service_ids: serviceIds
      });
      if (sequence !== loadAvailableSlots.sequence) return '';
      const slots = Array.isArray(response?.available_slots) ? response.available_slots : [];
      if (!slots.length) {
        root.textContent = response?.message || 'Không còn khung giờ phù hợp cho tổng thời lượng dịch vụ đã chọn.';
        return '';
      }
      let selected = slots.some(slot => slot.start_time === chosenTime) ? chosenTime : '';
      slots.forEach(slot => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'booking-time-option';
        button.textContent = slot.start_time;
        button.setAttribute('aria-pressed', String(selected === slot.start_time));
        button.addEventListener('click', () => {
          selected = slot.start_time;
          root.querySelectorAll('button').forEach(item =>
            item.setAttribute('aria-pressed', String(item === button)));
          root.dispatchEvent(new CustomEvent('salonbook:slot-selected', { detail: selected }));
        });
        root.append(button);
      });
      return selected;
    } catch (error) {
      if (sequence !== loadAvailableSlots.sequence) return '';
      root.textContent = error.message || 'Không thể tải khung giờ trống.';
      return '';
    }
  }
  loadAvailableSlots.sequence = 0;

  async function initSelect() {
    const form = $('booking-select-form');
    if (!form) return;
    if (!requireApi()) return;

    const salonId = salonIdFromPage();
    const prior = draftData();
    let salon;
    try {
      salon = await fetchSalon(salonId || prior?.salonId);
    } catch (error) {
      form.hidden = true;
      setError('booking-gate', error.message || 'Không tải được salon.');
      if (error.status === 401) API.redirectToLogin();
      return;
    }

    const query = new URLSearchParams(location.search);
    const serviceFromUrl = query.get('serviceId') || query.get('service_id');
    const selectedIds = prior?.serviceIds?.length
      ? prior.serviceIds
      : (serviceFromUrl ? [String(serviceFromUrl)] : []);

    renderSelectOptions($('bk-service-options'), salon.servicesList, 'service', selectedIds);
    renderSelectOptions($('bk-stylist-options'), salon.stylists, 'stylist', [prior?.stylistId || '']);

    const dateInput = $('bk-select-date');
    if (dateInput) {
      dateInput.min = today();
      dateInput.value = prior?.date && prior.date >= today() ? prior.date : '';
    }

    let chosenTime = prior?.time || '';
    let activeSlotRequest = 0;

    const selectedServices = () => salon.servicesList.filter(service =>
      getSelectedServiceIds(form).includes(String(service.id)));
    const selectedStylist = () => selectedStylistId(form);

    function refreshSummary() {
      makeSummary(salon, selectedServices(), {
        stylistId: selectedStylist(),
        date: dateInput?.value,
        time: chosenTime
      });
    }

    async function refreshSlots() {
      activeSlotRequest++;
      const localId = activeSlotRequest;
      const ids = getSelectedServiceIds(form);
      const stylistId = selectedStylist();
      const date = dateInput?.value || '';
      const currentChosen = chosenTime;
      const newChosen = await loadAvailableSlots(
        salon, ids, stylistId, date, currentChosen, true
      );
      if (localId !== activeSlotRequest) return;
      chosenTime = newChosen;
      refreshSummary();
    }

    form.addEventListener('change', async event => {
      if (event.target.matches('input[name="service"], input[name="stylist"], #bk-select-date')) {
        if (event.target.matches('input[name="stylist"], #bk-select-date')) chosenTime = '';
        refreshSummary();
        await refreshSlots();
      }
    });
    $('bk-time-options')?.addEventListener('salonbook:slot-selected', event => {
      chosenTime = event.detail || '';
      refreshSummary();
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      setError('bk-select-error', '');
      const ids = getSelectedServiceIds(form);
      const stylistId = selectedStylist();
      const date = dateInput?.value || '';
      if (!ids.length) return setError('bk-select-error', 'Vui lòng chọn ít nhất một dịch vụ.');
      if (!stylistId) return setError('bk-select-error', 'Vui lòng chọn chuyên viên.');
      if (!date || date < today()) return setError('bk-select-error', 'Vui lòng chọn ngày hợp lệ trong tương lai.');
      if (!chosenTime) return setError('bk-select-error', 'Vui lòng chọn khung giờ còn trống từ hệ thống.');

      const draft = {
        salonId: salon.id,
        serviceIds: ids,
        selections: ids.map(serviceId => ({ serviceId, stylistId, date, time: chosenTime })),
        source: 'api-booking',
        createdAt: new Date().toISOString()
      };
      if (!write(DRAFT_KEY, draft)) {
        return setError('bk-select-error', 'Không lưu được thông tin lựa chọn trong phiên này.');
      }
      sessionStorage.removeItem(CONTACT_KEY);
      sessionStorage.removeItem(RESULT_KEY);
      location.href = 'booking-customer.html';
    });

    refreshSummary();
    await refreshSlots();
  }

  function voucherOptionLabel(voucher) {
    const discount = voucher.discount_type === 'percent'
      ? `Giảm ${Number(voucher.discount_value).toLocaleString('vi-VN')}%${voucher.max_discount
          ? ` (tối đa ${money(voucher.max_discount)})`
          : ''}`
      : `Giảm ${money(voucher.discount_value)}`;
    const minimum = Number(voucher.min_order_value || 0) > 0
      ? ` · Đơn từ ${money(voucher.min_order_value)}`
      : '';
    return `${voucher.name} · ${voucher.code} — ${discount}${minimum}`;
  }

  async function initCustomer() {
    const form = $('booking-customer-form');
    if (!form) return;
    if (!requireApi()) return;
    const draft = draftData();
    if (!draft?.salonId || !draft.serviceIds.length || !draft.stylistId || !draft.date || !draft.time) {
      form.hidden = true;
      setError('booking-gate', 'Thông tin đặt lịch chưa đầy đủ. Vui lòng quay lại chọn dịch vụ, chuyên viên, ngày và giờ.');
      return;
    }

    let salon;
    let profile;
    try {
      [salon, profile] = await Promise.all([
        fetchSalon(draft.salonId),
        API.get('/profile')
      ]);
    } catch (error) {
      form.hidden = true;
      setError('booking-gate', error.message || 'Không tải được thông tin tài khoản.');
      if (error.status === 401) API.redirectToLogin();
      return;
    }

    const user = profile?.user || {};
    const services = salon.servicesList.filter(service => draft.serviceIds.includes(String(service.id)));
    if (services.length !== draft.serviceIds.length) {
      form.hidden = true;
      setError('booking-gate', 'Một hoặc nhiều dịch vụ không còn khả dụng. Vui lòng quay lại chọn dịch vụ.');
      return;
    }

    $('bk-customer-name').value = user.full_name || '';
    $('bk-customer-phone').value = user.phone || '';
    $('bk-customer-email').value = user.email || '';
    $('bk-customer-name').readOnly = true;
    $('bk-customer-phone').readOnly = true;
    $('bk-customer-email').readOnly = true;

    const backLinks = [$('bk-change-selection'), $('bk-back-select')];
    backLinks.forEach(link => {
      if (link) link.href = draft.source === 'cart-checkout' ? 'cart.html' : `booking-select.html?salonId=${encodeURIComponent(salon.id)}`;
    });

    const voucherSelect = $('bk-voucher-select');
    const paymentSelect = $('bk-payment-method');
    const savedContact = read(CONTACT_KEY) || {};
    let voucherPreview = null;
    let voucherPreviewCode = '';
    let voucherRequestSequence = 0;
    let availableVouchers = [];

    if (paymentSelect) {
      const legacy = paymentSelect.querySelector('option[value="payos"]');
      if (legacy) {
        legacy.value = 'vnpay';
        legacy.textContent = 'VNPAY Sandbox (thanh toán trực tuyến)';
      }
      const holdHint = $('bk-hold-hint');
      if (holdHint) holdHint.textContent = 'VNPAY Sandbox giữ slot theo thời hạn do máy chủ trả về. Tiền mặt được thanh toán trực tiếp tại salon.';
    }

    async function loadVoucherOptions() {
      if (!voucherSelect) return;
      voucherSelect.disabled = true;
      voucherSelect.replaceChildren(new Option('-- Không áp dụng voucher --', ''));
      setText('bk-voucher-hint', 'Đang tải voucher còn hiệu lực của salon...');

      try {
        const response = await API.get('/booking/available-vouchers', {
          salon_id: salon.id,
          service_ids: draft.serviceIds.map(Number)
        });
        availableVouchers = Array.isArray(response?.available_vouchers)
          ? response.available_vouchers
          : [];

        const fragment = document.createDocumentFragment();
        availableVouchers.forEach(voucher => {
          const option = new Option(voucherOptionLabel(voucher), voucher.code);
          option.disabled = !voucher.can_apply;
          if (!voucher.can_apply && voucher.reason) option.title = voucher.reason;
          fragment.append(option);
        });
        voucherSelect.append(fragment);
        voucherSelect.disabled = false;
        setText('bk-voucher-hint', availableVouchers.length
          ? 'Chọn voucher phù hợp để xem mức giảm được áp dụng.'
          : 'Salon hiện chưa có voucher còn hiệu lực.');
      } catch (error) {
        availableVouchers = [];
        voucherSelect.disabled = false;
        setText('bk-voucher-hint', error.message || 'Không tải được danh sách voucher. Bạn vẫn có thể tiếp tục không dùng voucher.');
      }
    }

    async function applyVoucher() {
      const requestId = ++voucherRequestSequence;
      const code = String(voucherSelect?.value || '').trim().toUpperCase();
      setError('bk-customer-error', '');

      if (!code) {
        voucherPreview = null;
        voucherPreviewCode = '';
        setText('bk-voucher-hint', availableVouchers.length
          ? 'Bạn chưa áp dụng voucher.'
          : 'Không áp dụng voucher.');
        makeSummary(salon, services, draft, null, {
          ...savedContact,
          voucher_code: '',
          payment_method: paymentSelect?.value || 'cash'
        });
        return true;
      }

      const offer = availableVouchers.find(item => String(item.code).toUpperCase() === code);
      if (!offer || !offer.can_apply) {
        voucherPreview = null;
        voucherPreviewCode = '';
        const reason = offer?.reason || 'Voucher không còn khả dụng cho đơn hàng này.';
        setText('bk-voucher-hint', reason);
        setError('bk-customer-error', reason);
        makeSummary(salon, services, draft, null, {
          ...savedContact,
          voucher_code: '',
          payment_method: paymentSelect?.value || 'cash'
        });
        return false;
      }

      setText('bk-voucher-hint', 'Đang kiểm tra điều kiện voucher...');
      try {
        const response = await API.post('/booking/voucher-preview', {
          salon_id: salon.id,
          service_ids: draft.serviceIds.map(Number),
          voucher_code: code
        });
        if (requestId !== voucherRequestSequence) return false;

        voucherPreview = response?.pricing || null;
        voucherPreviewCode = voucherPreview
          ? String(response.voucher_code || '').toUpperCase()
          : '';
        if (!voucherPreview || voucherPreview.final_price === undefined) {
          throw new Error('Máy chủ chưa trả về kết quả áp dụng voucher.');
        }

        setText('bk-voucher-hint',
          `Đã áp dụng ${response.voucher_code}: giảm ${money(voucherPreview.discount_amount)}.`);
        makeSummary(salon, services, draft, voucherPreview, {
          ...savedContact,
          voucher_code: response.voucher_code,
          payment_method: paymentSelect?.value || 'cash'
        });
        return true;
      } catch (error) {
        if (requestId !== voucherRequestSequence) return false;
        voucherPreview = null;
        voucherPreviewCode = '';
        setText('bk-voucher-hint', 'Không áp dụng được voucher này.');
        setError('bk-customer-error', error.message || 'Voucher không hợp lệ.');
        makeSummary(salon, services, draft, null, {
          ...savedContact,
          voucher_code: '',
          payment_method: paymentSelect?.value || 'cash'
        });
        return false;
      }
    }

    await loadVoucherOptions();

    if (voucherSelect) {
      const savedCode = String(savedContact.voucher_code || '').toUpperCase();
      const savedOffer = availableVouchers.find(item =>
        String(item.code).toUpperCase() === savedCode && item.can_apply
      );
      if (savedOffer) {
        voucherSelect.value = savedOffer.code;
        await applyVoucher();
      } else if (savedCode) {
        setText('bk-voucher-hint', 'Voucher đã chọn trước đó không còn khả dụng. Vui lòng chọn voucher khác.');
      }
      voucherSelect.addEventListener('change', applyVoucher);
    }

    paymentSelect?.addEventListener('change', () => {
      makeSummary(salon, services, draft, voucherPreview, {
        ...savedContact,
        voucher_code: voucherPreviewCode,
        payment_method: paymentSelect.value || 'cash'
      });
    });

    makeSummary(salon, services, draft, voucherPreview, {
      ...savedContact,
      voucher_code: voucherPreviewCode,
      payment_method: paymentSelect?.value || 'cash'
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      setError('bk-customer-error', '');
      if (!form.reportValidity()) return;

      const note = $('bk-customer-note')?.value.trim() || '';
      if (note.length > 2000) {
        return setError('bk-customer-error', 'Ghi chú tối đa 2.000 ký tự.');
      }

      const code = String(voucherSelect?.value || '').trim().toUpperCase();
      if (code) {
        const valid = await applyVoucher();
        if (!valid || voucherPreviewCode !== code) return;
      } else {
        voucherPreview = null;
        voucherPreviewCode = '';
      }

      const method = paymentSelect?.value === 'vnpay' ? 'vnpay' : 'cash';
      const contact = {
        name: $('bk-customer-name')?.value.trim() || user.full_name || '',
        phone: $('bk-customer-phone')?.value.trim() || user.phone || '',
        email: $('bk-customer-email')?.value.trim() || user.email || '',
        note,
        voucher_code: code,
        voucher_pricing: voucherPreview,
        payment_method: method
      };
      if (!write(CONTACT_KEY, contact)) {
        return setError('bk-customer-error', 'Không thể lưu thông tin đặt lịch trong phiên này.');
      }
      location.href = 'booking-review.html';
    });
  }

  async function recheckSlot(salonId, stylistId, date, serviceIds, time) {
    const response = await API.get('/booking/available-slots', {
      salon_id: salonId,
      stylist_id: stylistId,
      date,
      service_ids: serviceIds
    });
    const slots = Array.isArray(response?.available_slots) ? response.available_slots : [];
    return slots.some(slot => slot.start_time === time);
  }

  async function initReview() {
    const button = $('bk-confirm-btn');
    if (!button) return;
    if (!requireApi()) return;

    const draft = draftData();
    const contact = read(CONTACT_KEY);
    if (!draft?.salonId || !contact) {
      button.disabled = true;
      setError('booking-gate', 'Thiếu dữ liệu đặt lịch. Vui lòng quay lại bước trước.');
      return;
    }

    let salon;
    try {
      salon = await fetchSalon(draft.salonId);
    } catch (error) {
      button.disabled = true;
      setError('booking-gate', error.message);
      if (error.status === 401) API.redirectToLogin();
      return;
    }

    const services = salon.servicesList.filter(service => draft.serviceIds.includes(String(service.id)));
    if (services.length !== draft.serviceIds.length) {
      button.disabled = true;
      setError('booking-gate', 'Dịch vụ đã thay đổi. Vui lòng quay lại chọn dịch vụ.');
      return;
    }

    setText('bk-review-name', contact.name);
    setText('bk-review-phone', contact.phone);
    setText('bk-review-email', contact.email || 'Không cung cấp');
    setText('bk-review-note', contact.note || 'Không có');
    makeSummary(salon, services, draft, contact.voucher_pricing || null, contact);

    button.addEventListener('click', async () => {
      if (!$('bk-final-agree')?.checked) {
        setError('bk-review-error', 'Vui lòng xác nhận đã kiểm tra thông tin.');
        return;
      }
      button.disabled = true;
      button.textContent = 'Đang tạo lịch hẹn...';
      setError('bk-review-error', '');

      try {
        // Fresh slot check is a UX guard. BookingController repeats the overlap
        // check inside a database transaction and is the final authority.
        const stillAvailable = await recheckSlot(
          salon.id, draft.stylistId, draft.date, draft.serviceIds.map(Number), draft.time
        );
        if (!stillAvailable) {
          throw new Error('Khung giờ vừa được người khác đặt hoặc không còn phù hợp. Vui lòng quay lại chọn giờ khác.');
        }

        const created = await API.post('/booking', {
          salon_id: Number(salon.id),
          stylist_id: Number(draft.stylistId),
          service_ids: draft.serviceIds.map(Number),
          booking_date: draft.date,
          start_time: draft.time,
          voucher_code: contact.voucher_code || null,
          customer_note: contact.note || null
        });

        const booking = created?.booking;
        if (!booking?.id) throw new Error('Máy chủ không trả về mã Booking.');

        if (draft.source === 'cart-checkout') {
          try {
            const raw = read(DRAFT_KEY);
            const current = window.SalonCart?.getTotals?.().items || [];
            for (const saved of raw?.cartItems || []) {
              const item = current.find(i => String(i.key) === saved.key &&
                String(i.salonId) === saved.salonId && String(i.serviceId) === saved.serviceId &&
                String(i.stylistId) === saved.stylistId && String(i.bookingDate) === saved.date &&
                String(i.bookingTime) === saved.time);
              if (item) window.SalonCart.removeFromCart(item.key);
            }
            sessionStorage.removeItem(DRAFT_KEY);
          } catch (error) { console.warn('Không cập nhật được giỏ hàng sau khi tạo Booking.', error); }
        }
        const method = contact.payment_method === 'vnpay' ? 'vnpay' : 'cash';
        write(RESULT_KEY, {
          booking_id: booking.id,
          payment_method: method,
          voucher_code: contact.voucher_code || '',
          voucher_pricing: contact.voucher_pricing || null
        });

        try {
          if (method === 'vnpay') {
            const payment = await API.post(`/my-bookings/${booking.id}/vnpay`, {});
            if (!payment?.checkout_url) throw new Error('Máy chủ chưa trả về liên kết VNPAY.');
            location.assign(payment.checkout_url);
            return;
          }
          await API.post(`/my-bookings/${booking.id}/cash`, {});
          location.href = `booking-result.html?booking_id=${encodeURIComponent(booking.id)}`;
        } catch (paymentError) {
          // Keep the Booking ID: a Payment API error must not hide a Booking
          // already created in the database.
          location.href = `booking-result.html?booking_id=${encodeURIComponent(booking.id)}&payment_error=1`;
        }
      } catch (error) {
        setError('bk-review-error', error.message || 'Không thể tạo Booking. Vui lòng thử lại.');
        button.disabled = false;
        button.textContent = 'Xác nhận đặt lịch';
      }
    });
  }

  function bookingStatusLabel(status) {
  return ({
    pending: 'Đang chờ xử lý',
    confirmed: 'Đã xác nhận',
    completed: 'Hoàn thành',
    cancelled: 'Đã hủy'
  })[status] || status || 'Chưa rõ';
}
  function paymentStatusLabel(status) {
    return ({
      pending: 'Chờ thanh toán',
      paid: 'Đã thanh toán',
      failed: 'Thất bại',
      cancelled: 'Đã hủy giao dịch',
      expired: 'Hết hạn'
    })[status] || status || 'Chưa có Payment';
  }
  async function initResult() {
    if (!$('bk-result-code')) return;
    if (!requireApi())
      return;
    const params = new URLSearchParams(location.search);
    const saved = read(RESULT_KEY) || {};
    const bookingId = params.get('booking_id') || saved.booking_id;
    if (!bookingId) {
      setText('bk-result-code', 'Không tìm thấy mã Booking');
      setError('booking-gate', 'Thiếu booking_id.');
      return;
    }

    setText('bk-result-code', `Booking #${bookingId}`);

    let countdownTimer = null;

    function renderBooking(booking) {
      const payments = Array.isArray(booking.payments)
        ? booking.payments : [];

      const payment = [...payments].sort(
        (a, b) => Number(b.id) - Number(a.id)
      )[0] || null;

      const salon = booking.salon || {};
      const stylist = booking.stylist || {};
      const services = Array.isArray(booking.services)
        ? booking.services : [];

      setText('bk-result-salon',
        salon.name || `Salon #${booking.salon_id}`);

      setText('bk-result-service',
        services.map(service => service.name).join(', ') || '—');

      setText('bk-result-stylist', stylist.name || '—');

      const date = typeof booking.booking_date === 'string'
        ? booking.booking_date.slice(0, 10)
        : booking.booking_date?.date || '';

      setText('bk-result-date',
        `${dateLabel(date)} · ${String(booking.start_time || '').slice(0, 5)}`);

      setText('bk-result-total', money(booking.total_price));

      setText('bk-result-voucher',
        booking.voucher?.code || 'Không áp dụng');

      const method = payment?.method || payment?.payment_method;

      setText('bk-result-payment',
        method === 'vnpay' ? 'VNPAY Sandbox'
          : method === 'cash' ? 'Tiền mặt tại salon'
          : 'Chưa xác định');

      setText('bk-result-pay-status',
        paymentStatusLabel(payment?.status));

      setText('bk-result-status',
        bookingStatusLabel(booking.status));

      setText('bk-result-code',
        `Booking #${booking.id} · ${bookingStatusLabel(booking.status)}`);

      setText('bk-result-expires',
        booking.expires_at
          ? new Date(booking.expires_at).toLocaleString('vi-VN', {
              timeZone: 'Asia/Ho_Chi_Minh'
            })
          : 'Không còn giữ chỗ thanh toán');

      const pageTitle = document.querySelector(
        '.booking-result-card h1'
      );

      if (pageTitle) {
        pageTitle.textContent =
          booking.status === 'cancelled'
            ? 'Lịch hẹn đã bị hủy'
            : booking.status === 'completed'
              ? 'Lịch hẹn đã hoàn thành'
              : booking.status === 'confirmed'
                ? 'Lịch hẹn đã được xác nhận'
                : 'Đã tạo yêu cầu đặt lịch';
      }

      const lead = document.querySelector(
        '.booking-result-card .booking-lead'
      );

      if (lead) {
        lead.textContent =
          payment?.status === 'paid'
            ? 'Thanh toán đã được hệ thống xác nhận.'
            : method === 'cash' && payment?.status === 'pending'
              ? 'Thanh toán tiền mặt tại salon.'
              : payment?.status === 'pending'
                ? 'Giao dịch đang chờ hệ thống xác nhận.'
                : 'Trạng thái được cập nhật từ hệ thống SalonBook.';
      }

      const notice = document.querySelector(
        '.booking-result-card .booking-notice'
      );

      if (notice) {
        notice.textContent =
          !payment && params.get('payment_error') === '1'
            ? 'Booking đã được tạo nhưng chưa có Payment. Vui lòng kiểm tra lịch sử đặt lịch.'
            : payment?.status === 'paid'
              ? 'Hệ thống đã ghi nhận thanh toán.'
              : booking.expires_at
                ? 'Thời gian giữ slot được lấy trực tiếp từ máy chủ.'
                : 'Theo dõi trạng thái trong lịch sử đặt lịch.';
      }

      if (countdownTimer !== null) {
        window.clearInterval(countdownTimer);
        countdownTimer = null;
      }

      document.getElementById('bk-result-countdown')?.remove();

      if (
        booking.expires_at &&
        booking.status === 'pending' &&
        payment?.status !== 'paid'
      ) {
        const target = Date.parse(booking.expires_at);

        if (Number.isFinite(target) && notice) {
          const countdown = document.createElement('p');
          countdown.id = 'bk-result-countdown';
          countdown.className = 'booking-notice';

          notice.insertAdjacentElement('afterend', countdown);

          const draw = () => {
            const remaining = Math.max(0, target - Date.now());
            const seconds = Math.floor(remaining / 1000);

            countdown.textContent = remaining > 0
              ? `Thời gian giữ slot còn lại: ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
              : 'Đã hết thời gian giữ slot. Đang chờ hệ thống xử lý.';

            if (remaining <= 0 && countdownTimer !== null) {
              window.clearInterval(countdownTimer);
              countdownTimer = null;
            }
          };

          draw();

          if (target > Date.now()) {
            countdownTimer = window.setInterval(draw, 1000);
          }
        }
      }

      return payment;
    }

    // Hiển thị dữ liệu ngay sau request đầu tiên.
    // Tiếp tục kiểm tra VNPAY ở phía sau.
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        const booking = await API.get(
          `/my-bookings/${encodeURIComponent(bookingId)}`
        );

        const payment = renderBooking(booking);

        if (
          booking.status === 'cancelled' ||
          booking.status === 'completed' ||
          payment?.method !== 'vnpay' ||
          payment?.status !== 'pending'
        ) {
          break;
        }

      } catch (error) {
        if (error.status === 401) {
          API.redirectToLogin();
          return;
        }

        setError('booking-gate',
          error.message || 'Không tải được thông tin lịch hẹn.');

        break;
      }

      if (attempt < 9) {
        await wait(2500);
      }
    }
  }

  async function init() {
    if (!API) {
      requireApi();
      return;
    }
    try {
      await initSelect();
      await initCustomer();
      await initReview();
      await initResult();
    } catch (error) {
      setError('booking-gate', error.message || 'Đã xảy ra lỗi khi tải quy trình đặt lịch.');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.SalonBookBooking = Object.freeze({
    bookingStatusLabel,
    paymentStatusLabel,
    salonIdFromPage,
  });
})(window, document);
