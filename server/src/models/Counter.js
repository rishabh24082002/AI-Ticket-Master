import mongoose from 'mongoose';

/** Atomic sequence generator (used for human-friendly ticket numbers like TKT-1001). */
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 1000 },
});

counterSchema.statics.next = async function next(name) {
  const doc = await this.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true },
  );
  return doc.seq;
};

export const Counter = mongoose.model('Counter', counterSchema);
