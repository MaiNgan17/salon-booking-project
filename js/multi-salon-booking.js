/* SalonBook multi-salon Booking API flow - HV14.
 * One database Booking per salon/stylist/date/time group.
 * A VNPAY Payment is created separately for each Booking; no cross-booking payment batch.
 */
(function (window, document) {
  'use strict';

  const API = window.API;
  const DRAFT_KEY = 'salonbook_multi_booking_draft_v2';
  const CONTACT_KEY = 'salonbook_multi_customer_v2';
  const RESULT_KEY = 'salonbook_multi_booking_result_v2';
  const $ = id => document.getElementById(id);
  const money = value => Number(value || 0).toLocaleString('vi-VN') + ' ₫';
  const read = key => {
    try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (_) { return null; }
  };
  const write = (key, value) => {
    try { sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; }
  };
  const text = (id, value) => { if ($(id)) $(id).textContent = String(value ?? '—'); };
  const notice = (id, message) => {
    const el = $(id);
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
  };
  const dateLabel = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))
    ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : '—';

  function allCartItems() {
    return window.SalonCart?.getTotals?.().items || [];
  }
  function selectedCartItems() {
    return window.SalonBookCartSelection?.getSelectedItems?.() || allCartItems();
  }
  function validCartItems(items) {
    if (!Array.isArray(items) || !items.length) return 'Vui lòng chọn ít nhất một dịch vụ trong giỏ.';
    for (const item of items) {
      if (!item.salonId || !item.serviceId || !item.stylistId || !item.bookingDate || !item.bookingTime) {
        return `Dịch vụ ${item.serviceName || item.serviceId || ''} chưa có đủ chuyên viên, ngày và giờ.`;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(item.bookingDate)) ||
          !/^\d{2}:\d{2}$/.test(String(item.bookingTime))) {
        return `Thông tin lịch của ${item.serviceName || item.serviceId} không hợp lệ.`;
      }
    }
    for (const item of items) {
      if (!Number.isSafeInteger(Number(item.duration)) || Number(item.duration) <= 0 ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.bookingTime)) {
        return `Thời lượng hoặc giờ của ${item.serviceName || item.serviceId} không hợp lệ.`;
      }
    }
    return overlapError(groupAppointments(items));
  }

  function overlapError(groups) {
    const intervals = groups.map(g => ({ ...g,
      start: Date.parse(`${g.date}T${g.time}:00+07:00`) }));
    const fmt = timestamp => new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).format(timestamp);
    for (let i = 0; i < intervals.length; i++) {
      const a = intervals[i];
      if (!Number.isFinite(a.start) || !Number.isFinite(a.duration) || a.duration <= 0) return 'Lịch dự kiến không hợp lệ.';
      for (const b of intervals.slice(i + 1)) {
        const ae = a.start + a.duration * 60000;
        const be = b.start + b.duration * 60000;
        if (a.start < be && b.start < ae) {
          return `Trùng lịch: ${a.localName} (${dateLabel(a.date)} ${a.time}–${fmt(ae)}) và ${b.localName} (${dateLabel(b.date)} ${b.time}–${fmt(be)}). Vui lòng đổi giờ hoặc bỏ chọn một lịch.`;
        }
      }
    }
    return '';
  }

  async function verifySlots(groups) {
    if (!API) throw new Error('Không tải được API kiểm tra lịch.');
    const checked = await Promise.all(groups.map(async group => {
      const result = await API.get('/booking/available-slots', {
        salon_id: group.salonId, stylist_id: group.stylistId,
        date: group.date, service_ids: group.serviceIds.join(',')
      });
      if (!Array.isArray(result.available_slots) || !result.available_slots.some(slot => slot.start_time === group.time)) {
        throw new Error(`${group.localName}: khung giờ ${group.time} ngày ${dateLabel(group.date)} không còn khả dụng. Vui lòng chỉnh sửa lịch.`);
      }
      const duration = Number(result.duration_minutes);
      if (!Number.isSafeInteger(duration) || duration <= 0) throw new Error('Không xác định được thời lượng dịch vụ.');
      return { ...group, duration };
    }));
    const error = overlapError(checked);
    if (error) throw new Error(error);
  }

  function groupAppointments(items) {
    const map = new Map();
    items.forEach(item => {
      const date = String(item.bookingDate || item.date || '');
      const time = String(item.bookingTime || item.time || '');
      const key = [item.salonId, item.stylistId, date, time].join('|');
      if (!map.has(key)) {
        map.set(key, {
          key,
          salonId: Number(item.salonId),
          stylistId: Number(item.stylistId),
          date,
          time,
          serviceIds: [],
          duration: 0,
          itemKeys: [],
          localName: item.salonName || `Salon #${item.salonId}`
        });
      }
      const group = map.get(key);
      if (!group.serviceIds.includes(Number(item.serviceId))) {
        group.serviceIds.push(Number(item.serviceId));
        group.duration += Number(item.duration);
      }
      group.itemKeys.push(String(item.key));
    });
    return [...map.values()];
  }

  let starting = false;
  async function startFromCartItems(items) {
    if (starting) return false;
    const error = validCartItems(items);
    if (error) {
      notice('cart-batch-error', error);
      notice('sb-multi-status', error);
      return false;
    }
    starting = true;
    try {
      await verifySlots(groupAppointments(items));
      const current = allCartItems();
      const signature = item => JSON.stringify([item.key, item.salonId, item.serviceId, item.stylistId, item.bookingDate, item.bookingTime, item.duration]);
      if (items.some(item => !current.some(now => signature(now) === signature(item)))) {
        throw new Error('Giỏ hàng đã thay đổi. Vui lòng kiểm tra lại.');
      }
    } catch (error) {
      notice('cart-batch-error', error.message || 'Không kiểm tra được khung giờ. Vui lòng thử lại.');
      return false;
    } finally { starting = false; }
    const groups = groupAppointments(items);
    if (groups.length === 1) {
      const g = groups[0];
      if (!write('salonbook_pending_booking', {
        salonId: g.salonId, serviceIds: g.serviceIds.map(String),
        selections: g.serviceIds.map(serviceId => ({ serviceId: String(serviceId),
          stylistId: String(g.stylistId), date: g.date, time: g.time })),
        source: 'cart-checkout', cartItems: items.map(item => ({ key: String(item.key),
          salonId: String(item.salonId), serviceId: String(item.serviceId),
          stylistId: String(item.stylistId), date: String(item.bookingDate), time: String(item.bookingTime) })),
        createdAt: new Date().toISOString()
      })) { notice('cart-batch-error', 'Không lưu được lựa chọn.'); return false; }
      sessionStorage.removeItem('salonbook_booking_customer_v2');
      sessionStorage.removeItem('salonbook_booking_result_v2');
      location.href = 'booking-customer.html';
      return true;
    }
    const draft = {
      selections: items.map(item => ({
        key: String(item.key),
        salonId: Number(item.salonId),
        serviceId: Number(item.serviceId),
        stylistId: Number(item.stylistId),
        date: String(item.bookingDate || item.date),
        time: String(item.bookingTime || item.time)
      })),
      createdAt: new Date().toISOString()
    };
    if (!write(DRAFT_KEY, draft)) {
      notice('cart-batch-error', 'Không lưu được bản nháp nhiều salon trong phiên này.');
      return false;
    }
    sessionStorage.removeItem(CONTACT_KEY);
    sessionStorage.removeItem(RESULT_KEY);
    location.href = 'booking-multi-customer.html';
    return true;
  }

  function currentDraftItems() {
    const draft = read(DRAFT_KEY);
    if (!draft || !Array.isArray(draft.selections) || !draft.selections.length) {
      return { error: 'Chưa có dịch vụ được chọn. Hãy quay lại giỏ hàng.' };
    }
    const current = allCartItems();
    const chosen = [];
    for (const saved of draft.selections) {
      const item = current.find(candidate => String(candidate.key) === String(saved.key));
      if (!item ||
          String(item.salonId) !== String(saved.salonId) ||
          String(item.serviceId) !== String(saved.serviceId) ||
          String(item.stylistId || '') !== String(saved.stylistId || '') ||
          String(item.bookingDate || item.date || '') !== String(saved.date || '') ||
          String(item.bookingTime || item.time || '') !== String(saved.time || '')) {
        return { error: 'Giỏ hàng đã thay đổi kể từ khi chọn lịch. Vui lòng quay lại giỏ hàng.' };
      }
      chosen.push(item);
    }
    const validation = validCartItems(chosen);
    return validation ? { error: validation } : { items: chosen, groups: groupAppointments(chosen) };
  }

  function renderDraftSummary(groups, items) {
    const total = items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
    text('sb-multi-total', money(total));
    text('sb-multi-count', `${items.length} dịch vụ · ${groups.length} lịch riêng · ${new Set(items.map(item => String(item.salonId))).size} salon`);
    const list = $('sb-multi-appointments');
    if (!list) return;
    list.replaceChildren();
    groups.forEach(group => {
      const card = document.createElement('article');
      card.className = 'sb-fg-appointment';
      const heading = document.createElement('h3');
      heading.textContent = group.localName;
      const detail = document.createElement('p');
      detail.textContent = `${dateLabel(group.date)} · ${group.time} · ${group.serviceIds.length} dịch vụ · stylist #${group.stylistId}`;
      card.append(heading, detail);
      list.append(card);
    });
  }

  function ensurePaymentMethod(form) {
    if ($('sb-multi-payment-method')) return $('sb-multi-payment-method');
    const field = document.createElement('div');
    field.className = 'sb-batch-field';
    const label = document.createElement('label');
    label.htmlFor = 'sb-multi-payment-method';
    label.textContent = 'Phương thức thanh toán cho từng lịch';
    const select = document.createElement('select');
    select.id = 'sb-multi-payment-method';
    select.name = 'payment_method';
    select.innerHTML = '<option value="cash">Tiền mặt tại salon</option><option value="vnpay">VNPAY Sandbox (mỗi Booking một giao dịch riêng)</option>';
    const hint = document.createElement('small');
    hint.textContent = 'Mỗi Booking sẽ có Payment riêng. Không gộp nhiều salon vào một giao dịch VNPAY.';
    field.append(label, select, hint);
    const note = $('sb-multi-note');
    (note?.closest('.sb-batch-field') || form.lastElementChild)?.insertAdjacentElement('afterend', field);
    return select;
  }

  async function initCustomer() {
    const form = $('sb-multi-customer-form');
    if (!form) return;
    if (!API) { hideCheckout('Không tải được API Client.'); return; }
    const active = currentDraftItems();
    if (active.error) { hideCheckout(active.error); return; }

    const user = await API.get('/profile').catch(error => {
      if (error.status === 401) API.redirectToLogin();
      throw error;
    }).catch(error => {
      hideCheckout(error.message || 'Không tải được thông tin khách hàng.');
      return null;
    });
    if (!user) return;

    const profile = user.user || {};
    const contact = read(CONTACT_KEY) || {};
    form.elements.namedItem('name').value = profile.full_name || contact.name || '';
    form.elements.namedItem('phone').value = profile.phone || contact.phone || '';
    form.elements.namedItem('email').value = profile.email || contact.email || '';
    const name = form.elements.namedItem('name');
    const phone = form.elements.namedItem('phone');
    const email = form.elements.namedItem('email');
    [name, phone, email].forEach(input => {
      if (input && String(input.value || '').trim()) input.readOnly = true;
    });
    form.elements.namedItem('note').value = contact.note || '';
    ensurePaymentMethod(form).value = contact.payment_method || 'cash';
    renderDraftSummary(active.groups, active.items);

    form.addEventListener('submit', event => {
      event.preventDefault();
      notice('sb-multi-error', '');
      const nameValue = String(name?.value || '').trim();
      const phoneValue = String(phone?.value || '').replace(/[\s().-]/g, '');
      if (nameValue.length < 2) return notice('sb-multi-error', 'Tài khoản chưa có họ tên hợp lệ. Hãy cập nhật hồ sơ.');
      if (!/^0[35789]\d{8}$/.test(phoneValue)) return notice('sb-multi-error', 'Tài khoản chưa có số điện thoại hợp lệ. Hãy cập nhật hồ sơ.');
      const latest = currentDraftItems();
      if (latest.error) return notice('sb-multi-error', latest.error);
      const payload = {
        name: nameValue,
        phone: phoneValue,
        email: String(email?.value || ''),
        note: String(form.elements.namedItem('note')?.value || '').trim(),
        payment_method: ensurePaymentMethod(form).value === 'vnpay' ? 'vnpay' : 'cash'
      };
      if (!write(CONTACT_KEY, payload)) return notice('sb-multi-error', 'Không lưu được thông tin liên hệ.');
      location.href = 'booking-multi.html';
    });
  }

  function hideCheckout(message, backHref = 'cart.html') {
    notice('sb-multi-status', message);
    const layout = document.querySelector('.sb-fg-grid');
    if (layout) layout.hidden = true;
    const status = $('sb-multi-status');
    if (status && !status.querySelector('a')) {
      const link = document.createElement('a');
      link.href = backHref;
      link.textContent = 'Quay lại để chỉnh sửa';
      status.append(document.createTextNode(' '), link);
    }
  }

  function renderReview(groups, items, contact) {
    const name = $('sb-multi-review-name');
    const phone = $('sb-multi-review-phone');
    const email = $('sb-multi-review-email');
    if (name) name.textContent = contact.name;
    if (phone) phone.textContent = contact.phone;
    if (email) email.textContent = contact.email || 'Chưa cung cấp';
    renderDraftSummary(groups, items);
  }

  async function setupVoucherChoices(groups, button) {
    const choices = new Map();
    const cards = $('sb-multi-appointments').children;
    for (const [index, group] of groups.entries()) {
      const response = await API.get('/booking/available-vouchers', {
        salon_id: group.salonId, service_ids: group.serviceIds.join(',')
      });
      const original = Number(response.original_price);
      if (!Number.isFinite(original) || original < 0) throw new Error('Không xác định được giá dịch vụ.');
      const select = document.createElement('select');
      select.className = 'sb-checkout-select';
      select.append(new Option('Không áp dụng voucher', ''));
      for (const offer of response.available_vouchers || []) {
        const option = new Option(`${offer.code} – ${offer.name || ''}${offer.can_apply ? ' (giảm ' + money(offer.discount_amount) + ')' : ' – ' + (offer.reason || 'Không đủ điều kiện')}`, offer.code);
        option.disabled = !offer.can_apply;
        select.append(option);
      }
      const label = document.createElement('label');
      label.textContent = 'Voucher cho lịch này';
      label.append(select);
      const detail = document.createElement('p');
      cards[index].append(label, detail);
      choices.set(group.key, { select, detail, original, offers: response.available_vouchers || [] });
    }
    const refresh = () => {
      let total = 0;
      for (const c of choices.values()) {
        const offer = c.offers.find(v => v.code === c.select.value && v.can_apply);
        const final = offer ? Number(offer.final_price) : c.original;
        c.detail.textContent = `Giá gốc: ${money(c.original)} · Giảm: ${money(c.original - final)} · Còn: ${money(final)}`;
        total += final;
      }
      text('sb-multi-total', money(total));
    };
    choices.forEach(c => c.select.addEventListener('change', refresh));
    refresh();
    return choices;
  }

  async function createOneBooking(group, contact, voucherCode) {
    // Refresh current salon/service data before posting. The POST endpoint
    // still performs authoritative price, ownership and overlap validation.
    const salonResponse = await API.get('/booking', { salon_id: group.salonId });
    const salon = salonResponse?.salon;
    if (!salon) throw new Error('Không tải được dữ liệu salon.');
    const services = Array.isArray(salon.services) ? salon.services : [];
    const validIds = new Set(services.map(service => Number(service.id)));
    if (group.serviceIds.some(id => !validIds.has(id))) {
      throw new Error('Một dịch vụ đã bị xóa hoặc không còn thuộc salon này.');
    }
    const stylistExists = (salon.stylists || []).some(stylist => Number(stylist.id) === group.stylistId);
    if (!stylistExists) throw new Error('Chuyên viên không còn thuộc salon này.');

    const created = await API.post('/booking', {
      salon_id: group.salonId,
      stylist_id: group.stylistId,
      service_ids: group.serviceIds,
      booking_date: group.date,
      start_time: group.time,
      voucher_code: voucherCode || null,
      customer_note: contact.note || null
    });
    const booking = created?.booking;
    if (!booking?.id) throw new Error('Máy chủ không trả về mã Booking.');

    const method = contact.payment_method === 'vnpay' ? 'vnpay' : 'cash';
    let payment = null;
    let paymentError = '';
    try {
      payment = method === 'vnpay'
        ? await API.post(`/my-bookings/${booking.id}/vnpay`, {})
        : await API.post(`/my-bookings/${booking.id}/cash`, {});
    } catch (error) {
      paymentError = error.message || 'Không tạo được Payment.';
    }
    return {
      ok: true,
      booking_id: booking.id,
      salon_id: group.salonId,
      salon_name: salon.name || group.localName,
      service_ids: group.serviceIds,
      date: group.date,
      time: group.time,
      total_price: booking.total_price,
      booking_status: booking.status || 'pending',
      payment_method: method,
      payment_status: payment?.payment?.status || payment?.status || (paymentError ? 'not_created' : 'pending'),
      checkout_url: payment?.checkout_url || null,
      expires_at: payment?.expires_at || booking.expires_at || null,
      payment_error: paymentError,
      item_keys: group.itemKeys
    };
  }

  async function initCheckout() {
    const button = $('sb-multi-confirm');
    if (!button) return;
    if (!API) { hideCheckout('Không tải được API Client.'); return; }
    const active = currentDraftItems();
    if (active.error) { hideCheckout(active.error); return; }
    const contact = read(CONTACT_KEY);
    if (!contact?.name || !contact?.phone) {
      hideCheckout('Thiếu thông tin khách hàng. Vui lòng nhập lại.', 'booking-multi-customer.html');
      return;
    }
    button.disabled = true;
    renderReview(active.groups, active.items, contact);
    const choices = await setupVoucherChoices(active.groups, button);
    button.disabled = false;
    button.addEventListener('click', async () => {
      notice('sb-multi-error', '');
      button.disabled = true;
      button.textContent = 'Đang tạo từng Booking...';
      const latest = currentDraftItems();
      if (latest.error) {
        notice('sb-multi-error', latest.error);
        button.disabled = false;
        button.textContent = 'Xác nhận đặt lịch →';
        return;
      }

      try {
        await verifySlots(latest.groups);
      } catch (error) {
        notice('sb-multi-error', error.message || 'Không kiểm tra được khung giờ.');
        button.disabled = false;
        button.textContent = 'Xác nhận đặt lịch →';
        return;
      }
      const codes = new Map();
      choices.forEach((c, key) => { codes.set(key, c.select.value); c.select.disabled = true; });
      try {
        for (const group of latest.groups) {
          const c = choices.get(group.key);
          if (!c) throw new Error('Lựa chọn đã thay đổi. Vui lòng quay lại giỏ hàng.');
          const code = codes.get(group.key);
          const fresh = await API.get('/booking/available-vouchers', { salon_id: group.salonId, service_ids: group.serviceIds.join(',') });
          if (Number(fresh.original_price) !== c.original) throw new Error('Giá dịch vụ đã thay đổi. Vui lòng tải lại trang xác nhận.');
          if (code) {
            const response = await API.post('/booking/voucher-preview', { salon_id: group.salonId, service_ids: group.serviceIds, voucher_code: code });
            const offer = c.offers.find(v => v.code === code);
            if (!offer || Number(response?.pricing?.final_price) !== Number(offer.final_price)) throw new Error('Mức giảm đã thay đổi. Vui lòng tải lại trang xác nhận.');
          }
        }
      } catch (error) {
        choices.forEach(c => { c.select.disabled = false; });
        notice('sb-multi-error', error.message || 'Không kiểm tra được voucher.');
        button.disabled = false;
        button.textContent = 'Xác nhận đặt lịch →';
        return;
      }
      const results = [];
      for (const group of latest.groups) {
        try {
          results.push(await createOneBooking(group, contact, codes.get(group.key)));
        } catch (error) {
          results.push({
            ok: false,
            salon_id: group.salonId,
            salon_name: group.localName,
            date: group.date,
            time: group.time,
            error: error.message || 'Không tạo được Booking.',
            item_keys: group.itemKeys
          });
        }
      }

      // Remove only services belonging to successfully created Bookings.
      results.filter(result => result.ok).forEach(result => {
        (result.item_keys || []).forEach(key => window.SalonCart?.removeFromCart?.(key));
      });

      const total = results.filter(result => result.ok)
        .reduce((sum, result) => sum + Number(result.total_price || 0), 0);
      const resultRecord = {
        created_at: new Date().toISOString(),
        payment_method: contact.payment_method,
        results,
        total
      };
      if (!write(RESULT_KEY, resultRecord)) {
        notice('sb-multi-error', 'Đã tạo Booking nhưng không lưu được kết quả hiển thị trong phiên. Hãy mở lịch sử đặt lịch.');
        button.disabled = false;
        return;
      }
      sessionStorage.removeItem(CONTACT_KEY);
      sessionStorage.removeItem(DRAFT_KEY);
      location.href = 'booking-multi-result.html';
    });
  }

  function addText(parent, tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = String(value ?? '');
    parent.append(node);
    return node;
  }

  function initResult() {
    const root = $('sb-multi-result-appointments');
    if (!root) return;
    const record = read(RESULT_KEY);
    if (!record || !Array.isArray(record.results)) {
      notice('sb-multi-result-missing', 'Không tìm thấy kết quả vừa tạo. Hãy mở lịch sử đặt lịch hoặc bắt đầu lại từ giỏ.');
      return;
    }
    root.replaceChildren();
    let successCount = 0;
    record.results.forEach(result => {
      const card = document.createElement('article');
      card.className = 'sb-fg-appointment';
      const title = addText(card, 'h3', '', result.salon_name || `Salon #${result.salon_id}`);
      addText(card, 'p', '', `${dateLabel(result.date)} · ${result.time || '—'}`);

      if (!result.ok) {
        addText(card, 'p', 'sb-batch-error', `Không tạo được lịch: ${result.error}`);
      } else {
        successCount++;
        addText(card, 'p', '', `Booking #${result.booking_id} · ${money(result.total_price)}`);
        addText(card, 'p', '', `Trạng thái lịch: ${result.booking_status === 'pending' ? 'Đang chờ xử lý' : result.booking_status}`);
        addText(card, 'p', '', `Payment: ${result.payment_status === 'pending' ? 'Chờ thanh toán' : result.payment_status}`);
        if (result.payment_error) {
          addText(card, 'p', 'sb-batch-error', `Lịch đã tạo nhưng Payment chưa tạo được: ${result.payment_error}`);
        }
        if (result.checkout_url) {
          const pay = addText(card, 'a', 'sb-fg-btn-yellow', 'Thanh toán VNPAY cho Booking này →');
          pay.href = result.checkout_url;
          pay.target = '_self';
          pay.rel = 'noopener';
        }
        const detail = addText(card, 'a', 'sb-fg-back', 'Xem trạng thái Booking');
        detail.href = `booking-result.html?booking_id=${encodeURIComponent(result.booking_id)}&method=${encodeURIComponent(result.payment_method || '')}`;
      }
      root.append(card);
    });
    text('sb-multi-result-code', `Đã tạo ${successCount}/${record.results.length} Booking`);
    text('sb-multi-result-count', `${successCount} lịch được tạo thành công · mỗi Booking có Payment riêng`);
    text('sb-multi-result-total', money(record.total));
  }

  function initCart() {
    const button = $('cart-book-all');
    if (!button) return;
    const sync = () => {
      const items = selectedCartItems();
      const invalid = validCartItems(items);
      button.disabled = Boolean(invalid);
      const guide = document.querySelector('.cart-booking-guide');
      if (guide) {
        guide.hidden = Boolean(invalid);
        guide.style.display = invalid ? 'none' : '';
      }
      button.textContent = items.length
        ? `Đặt ${items.length} dịch vụ đã chọn →`
        : 'Tích chọn dịch vụ để tiếp tục';
      if (invalid) notice('cart-batch-error', invalid);
      else notice('cart-batch-error', '');
    };
    button.addEventListener('click', () => startFromCartItems(selectedCartItems()));
    window.addEventListener('salonbook:cart-selection-change', sync);
    window.addEventListener('saloncart:change', sync);
    sync();
  }

  function init() {
    initCart();
    initCustomer().catch(error => hideCheckout(error.message || 'Không tải được thông tin khách hàng.'));
    initCheckout().catch(error => hideCheckout(error.message || 'Không tải được thông tin Booking.'));
    initResult();
  }

  window.SalonBookMultiBooking = Object.freeze({
    startFromCartItems,
    groupAppointments,
    validCartItems
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(window, document);
