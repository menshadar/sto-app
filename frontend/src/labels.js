export const ROLE = { client: 'Клієнт', administrator: 'Адміністратор', mechanic: 'Майстер', warehouse_manager: 'Менеджер складу' };
export const BOOKING_STATUS = { confirmed: 'Підтверджено', in_service: 'В обслуговуванні', completed: 'Виконано', cancelled: 'Скасовано' };
export const ORDER_STATUS = {
  new: 'Нове', diagnostics: 'Передано на діагностику', in_progress: 'В роботі',
  waiting_parts: 'Очікування запчастин', done: 'Виконано', closed: 'Закрито', cancelled: 'Скасовано',
};
export const REQUEST_STATUS = { pending: 'Очікує', approved: 'Підтверджено', rejected: 'Відхилено' };
export const AVAILABILITY = { in_stock: 'Є в наявності', low_stock: 'Недостатньо', out_of_stock: 'Немає' };

// Дзеркало допустимих переходів статусів замовлення з бекенду
export const TRANSITIONS = {
  new: ['diagnostics', 'cancelled'],
  diagnostics: ['in_progress', 'waiting_parts', 'cancelled'],
  waiting_parts: ['in_progress', 'cancelled'],
  in_progress: ['waiting_parts', 'done', 'cancelled'],
  done: ['in_progress'],
  closed: [],
  cancelled: [],
};
export const MECHANIC_TARGETS = ['in_progress', 'waiting_parts', 'done'];

export const fmtDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
export const fmtTime = (iso) => iso.slice(11, 16);
export const fmtDateTime = (iso) => `${fmtDate(iso)} ${fmtTime(iso)}`;
export const money = (n) =>
  `${Number(n).toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} грн`;
export const fmtDuration = (min) => {
  const h = Math.floor(min / 60); const m = min % 60;
  return [h ? `${h} год` : '', m ? `${m} хв` : ''].filter(Boolean).join(' ');
};
