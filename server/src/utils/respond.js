/** Consistent success envelope: { success: true, data, message? } */
export const ok = (res, data, { status = 200, message } = {}) =>
  res.status(status).json({ success: true, ...(message && { message }), data });
