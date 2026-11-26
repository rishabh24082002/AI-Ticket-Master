import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const messageSchema = new mongoose.Schema(
  {
    ticket: { type: ObjectId, ref: 'Ticket', required: true },
    sender: { type: ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    isInternal: { type: Boolean, default: false },
    aiAssisted: { type: Boolean, default: false },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

messageSchema.index({ ticket: 1, createdAt: 1 });

export const Message = mongoose.model('Message', messageSchema);
