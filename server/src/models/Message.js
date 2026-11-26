import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 * Conversation messages live in their own collection (not embedded in Ticket) so a long
 * conversation never bloats ticket documents / list queries, and messages can be paginated.
 */
const messageSchema = new mongoose.Schema(
  {
    ticket: { type: ObjectId, ref: 'Ticket', required: true },
    sender: { type: ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    // Internal notes are only visible to agents/admins - never to the customer.
    isInternal: { type: Boolean, default: false },
    // True when an agent sent (possibly edited) an AI-suggested reply. Useful for AI adoption analytics.
    aiAssisted: { type: Boolean, default: false },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

messageSchema.index({ ticket: 1, createdAt: 1 });

export const Message = mongoose.model('Message', messageSchema);
