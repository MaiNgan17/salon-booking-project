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

  function ensureVoucherInput() {
    const current = $('bk-voucher-select');
    if (!current || current.tagName === 'INPUT') return current;
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'bk-voucher-select';
    input.name = 'voucher_code';
    input.maxLength = 30;
    input.placeholder = 'Nhập mã voucher của salon';
    input.autocomplete = 'off';
    current.replaceWith(input);
    return input;
  }

  async function initCustomer() {
    const form = $('booking-customer-form');
    if (!form) return;
    if (!requireApi()) return;
    const draft = draftData();
    if (!draft?.salonId || !draft.serviceIds.length || !draft.stylistId || !draft.date || !draft.time) {
      form.hidden = true;
      setError('booking-gate', 'Bản nháp đặt lịch chưa đầy đủ. Vui lòng chọn lại dịch vụ, chuyên viên, ngày và giờ.');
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
      setError('booking-gate', 'Một hoặc nhiều dịch vụ đã ngừng tồn tại. Vui lòng quay lại chọn dịch vụ.');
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
      if (link) link.href = `booking-select.html?salonId=${encodeURIComponent(salon.id)}`;
    });

    const voucherInput = ensureVoucherInput();
    let voucherPreview = null;
    const applyButton = document.createElement('button');
    applyButton.type = 'button';
    applyButton.id = 'bk-voucher-apply';
    applyButton.className = 'booking-btn secondary';
    applyButton.textContent = 'Áp dụng voucher';
    voucherInput?.insertAdjacentElement('afterend', applyButton);

    const paymentSelect = $('bk-payment-method');
    if (paymentSelect) {
      const legacy = paymentSelect.querySelector('option[value="payos"]');
      if (legacy) {
        legacy.value = 'vnpay';
        legacy.textContent = 'VNPAY Sandbox (thanh toán trực tuyến)';
      }
      const holdHint = $('bk-hold-hint');
      if (holdHint) holdHint.textContent = 'VNPAY Sandbox giữ slot theo thời hạn expires_at do máy chủ trả về. Tiền mặt chưa được ghi nhận là đã thu.';
    }

    const context = () => ({ salon, services, appointment: draft });
    const applyVoucher = async () => {
      setError('bk-customer-error', '');
      const code = String(voucherInput?.value || '').trim();
      if (!code) {
        voucherPreview = null;
        setText('bk-voucher-hint', 'Không áp dụng voucher.');
        makeSummary(salon, services, draft, null, {
          payment_method: paymentSelect?.value || 'cash'
        });
        return true;
      }
      applyButton.disabled = true;
      try {
        const response = await API.post('/booking/voucher-preview', {
          salon_id: salon.id,
          service_ids: draft.serviceIds.map(Number),
          voucher_code: code
        });
        voucherPreview = response?.pricing || null;
        setText('bk-voucher-hint', voucherPreview
          ? `Đã áp dụng ${response.voucher_code}: giảm ${money(voucherPreview.discount_amount)}.`
          : 'Không nhận được kết quả kiểm tra voucher.');
        makeSummary(salon, services, draft, voucherPreview, {
          voucher_code: response.voucher_code,
          payment_method: paymentSelect?.value || 'cash'
        });
        return Boolean(voucherPreview);
      } catch (error) {
        voucherPreview = null;
        setError('bk-customer-error', error.message || 'Voucher không hợp lệ.');
        setText('bk-voucher-hint', 'Không áp dụng được voucher.');
        return false;
      } finally {
        applyButton.disabled = false;
      }
    };

    applyButton.addEventListener('click', applyVoucher);
    voucherInput?.addEventListener('input', () => {
      voucherPreview = null;
      setText('bk-voucher-hint', 'Mã voucher đã thay đổi. Nhấn Áp dụng để kiểm tra lại.');
    });
    voucherInput?.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        applyVoucher();
      }
    });
    if (read(CONTACT_KEY)?.voucher_code) {
      voucherInput.value = read(CONTACT_KEY).voucher_code;
      await applyVoucher();
    }

    makeSummary(salon, services, draft, voucherPreview, {
      payment_method: paymentSelect?.value || 'cash'
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      setError('bk-customer-error', '');
      if (!form.reportValidity()) return;
      const note = $('bk-customer-note')?.value.trim() || '';
      if (note.length > 2000) return setError('bk-customer-error', 'Ghi chú tối đa 2.000 ký tự.');
      const code = String(voucherInput?.value || '').trim();
      if (code && (!voucherPreview || voucherPreview.final_price === undefined)) {
        const ok = await applyVoucher();
        if (!ok) return;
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
    if (!requireApi()) return;
    const params = new URLSearchParams(location.search);
    const saved = read(RESULT_KEY) || {};
    const bookingId = params.get('booking_id') || saved.booking_id;
    if (!bookingId) {
      setText('bk-result-code', 'Không tìm thấy mã Booking');
      setError('booking-gate', 'Thiếu booking_id. Vui lòng mở lịch hẹn từ lịch sử đặt lịch.');
      return;
    }

    setText('bk-result-code', `Booking #${bookingId}`);
    let booking = null;
    let lastError = null;

    // VNPAY IPN is authoritative. Poll the customer-owned Booking for a short
    // period after browser return instead of trusting vnp_ResponseCode in URL.
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        booking = await API.get(`/my-bookings/${encodeURIComponent(bookingId)}`);
        const payments = Array.isArray(booking?.payments) ? booking.payments : [];
        if (!payments.length || payments.some(payment => payment.status !== 'pending')) break;
      } catch (error) {
        lastError = error;
        if (error.status === 401) {
          API.redirectToLogin();
          return;
        }
        break;
      }
      await wait(2500);
    }

    if (!booking) {
      setError('booking-gate', lastError?.message || 'Không tải được trạng thái Booking từ máy chủ.');
      return;
    }

    const payments = Array.isArray(booking.payments) ? booking.payments : [];
    const payment = payments[0] || null;
    const salon = booking.salon || {};
    const stylist = booking.stylist || {};
    const services = Array.isArray(booking.services) ? booking.services : [];

    setText('bk-result-salon', salon.name || `Salon #${booking.salon_id}`);
    setText('bk-result-service', services.map(service => service.name).join(', ') || '—');
    setText('bk-result-stylist', stylist.name || '—');
    const date = typeof booking.booking_date === 'string'
      ? booking.booking_date.slice(0, 10)
      : booking.booking_date?.date || '';
    setText('bk-result-date', `${dateLabel(date)} · ${String(booking.start_time || '').slice(0, 5)}`);
    setText('bk-result-total', money(booking.total_price));
    setText('bk-result-voucher', booking.voucher?.code || saved.voucher_code || 'Không áp dụng');
    const displayMethod = payment?.method || saved.payment_method || params.get('method');
    setText('bk-result-payment', displayMethod === 'vnpay'
      ? 'VNPAY Sandbox'
      : displayMethod === 'cash' ? 'Tiền mặt tại salon' : 'Chưa xác định');
    setText('bk-result-pay-status', paymentStatusLabel(payment?.status));
    setText('bk-result-expires', booking.expires_at
      ? new Date(booking.expires_at).toLocaleString('vi-VN')
      : 'Không còn giữ chỗ thanh toán');
    const statusNode = document.querySelector('#bk-result-code');
    if (statusNode) statusNode.textContent = `Booking #${booking.id} · ${bookingStatusLabel(booking.status)}`;

    const pageTitle = document.querySelector('.booking-result-card h1');
    if (pageTitle) pageTitle.textContent = booking.status === 'cancelled'
      ? 'Lịch hẹn đã bị hủy'
      : booking.status === 'confirmed' || booking.status === 'completed'
        ? 'Lịch hẹn đã được xác nhận'
        : 'Đã tạo yêu cầu đặt lịch';

    const lead = document.querySelector('.booking-result-card .booking-lead');
    if (lead) {
      lead.textContent = payment?.method === 'cash'
        ? 'Yêu cầu đã được lưu trên hệ thống. Thanh toán tiền mặt vẫn ở trạng thái chờ cho đến khi salon xác nhận và thực sự thu tiền.'
        : payment?.status === 'paid'
          ? 'Thanh toán đã được hệ thống xác nhận. Trạng thái lịch hẹn được đọc trực tiếp từ máy chủ.'
          : payment?.status === 'pending'
            ? 'Giao dịch đang chờ hệ thống đối soát. Trang không tự xác nhận thanh toán chỉ dựa trên đường dẫn quay về.'
            : 'Trạng thái hiện tại được đọc từ hệ thống SalonBook.';
    }

    const demoNotice = document.querySelector('.booking-result-card .booking-notice');
    if (demoNotice) {
      demoNotice.textContent = params.get('payment_error') === '1'
        ? 'Booking đã được tạo nhưng API tạo Payment chưa hoàn tất. Không gửi lại Booking; hãy kiểm tra lịch sử và nhờ nhóm thanh toán đối soát.'
        : booking.expires_at
          ? 'Thời gian giữ slot lấy từ expires_at trên backend; tải lại trang không đặt lại bộ đếm.'
          : 'Lịch hẹn không còn thời hạn giữ chỗ thanh toán. Theo dõi trạng thái trong lịch sử đặt lịch.';
    }

    if (booking.expires_at && booking.status === 'pending') {
      const target = Date.parse(booking.expires_at);
      if (Number.isFinite(target)) {
        let countdown = document.getElementById('bk-result-countdown');
        if (!countdown) {
          countdown = document.createElement('p');
          countdown.id = 'bk-result-countdown';
          countdown.className = 'booking-notice';
          demoNotice?.insertAdjacentElement('afterend', countdown);
        }
        const draw = () => {
          const remaining = Math.max(0, target - Date.now());
          const seconds = Math.floor(remaining / 1000);
          countdown.textContent = remaining > 0
            ? `Thời gian giữ slot còn lại: ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
            : 'Đã hết thời gian giữ slot. Hệ thống sẽ xử lý trạng thái theo Scheduler.';
        };
        draw();
        window.setInterval(draw, 1000);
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
