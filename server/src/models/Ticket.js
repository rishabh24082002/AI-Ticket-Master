import mongoose from 'mongoose';
import {
  ACTIVE_STATUSES,
  CATEGORIES,
  PRIORITIES,
  PRIORITY_WEIGHT,
  SENTIMENTS,
  SLA_HOURS,
  STATUS_VALUES,
  TICKET_STATUS,
} from '../utils/constants.js';

const { ObjectId } = mongoose.Schema.Types;

const historySchema = new mongoose.Schema(
  {
    action: { type: String, required: true }, // created | status | priority | assigned | category | rated ...
    by: { type: ObjectId, ref: 'User' },
    from: mongoose.Schema.Types.Mixed,
    to: mongoose.Schema.Types.Mixed,
    note: String, // e.g. 'AI triage' when the change was made automatically
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const aiSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['pending', 'completed', 'failed', 'disabled'], default: 'pending' },
    provider: { type: String, enum: ['claude', 'heuristic'] },
    model: String,
    summary: String,
    sentiment: { type: String, enum: SENTIMENTS },
    sentimentScore: { type: Number, min: -1, max: 1 },
    suggestedCategory: { type: String, enum: CATEGORIES },
    suggestedPriority: { type: String, enum: PRIORITIES },
    keywords: [String],
    analyzedAt: Date,
  },
  { _id: false },
);

const ticketSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, enum: CATEGORIES, default: 'general' },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    // Derived from priority; lets MongoDB sort urgent > high > medium > low using an index.
    priorityWeight: { type: Number, default: PRIORITY_WEIGHT.medium },
    status: { type: String, enum: STATUS_VALUES, default: TICKET_STATUS.OPEN },
    customer: { type: ObjectId, ref: 'User', required: true },
    assignedTo: { type: ObjectId, ref: 'User', default: null },
    tags: { type: [String], default: [] },

    ai: { type: aiSchema, default: () => ({}) },

    sla: {
      firstResponseDue: Date,
      resolutionDue: Date,
    },
    firstResponseAt: Date,
    resolvedAt: Date,
    closedAt: Date,
    lastActivityAt: { type: Date, default: Date.now },
    messageCount: { type: Number, default: 0 },

    rating: {
      score: { type: Number, min: 1, max: 5 },
      comment: { type: String, maxlength: 1000 },
      ratedAt: Date,
    },

    history: { type: [historySchema], default: [] },
  },
  {
    timestamps: true,
    // save() includes __v in its filter -> concurrent edits raise a VersionError (409) instead of silently overwriting
    optimisticConcurrency: true,
    toJSON: { virtuals: true, versionKey: false },
    toObject: { virtuals: true },
  },
);

/* ---------- Indexes (match the real query shapes used by the list endpoint / analytics) ---------- */
ticketSchema.index({ status: 1, priorityWeight: -1, createdAt: -1 }); // admin queue, default sort
ticketSchema.index({ customer: 1, createdAt: -1 }); // customer "my tickets"
ticketSchema.index({ assignedTo: 1, status: 1, updatedAt: -1 }); // agent workload & queue
ticketSchema.index({ category: 1, createdAt: -1 });
ticketSchema.index({ createdAt: -1 }); // analytics time-series
ticketSchema.index({ status: 1, 'sla.resolutionDue': 1 }); // overdue filter / SLA breach stats
ticketSchema.index(
  { subject: 'text', description: 'text', tags: 'text' },
  { weights: { subject: 5, tags: 3, description: 1 }, name: 'ticket_text_search' },
);

/* ---------- Virtuals ---------- */
ticketSchema.virtual('isOverdue').get(function isOverdue() {
  return Boolean(
    ACTIVE_STATUSES.includes(this.status) && this.sla?.resolutionDue && this.sla.resolutionDue < new Date(),
  );
});

/* ---------- Hooks ---------- */
ticketSchema.pre('validate', function syncDerivedFields() {
  if (this.isModified('priority') || this.isNew) {
    this.priorityWeight = PRIORITY_WEIGHT[this.priority];
    // (Re)compute SLA deadlines from the ticket's creation time whenever priority changes.
    const base = this.createdAt ?? new Date();
    const hours = SLA_HOURS[this.priority];
    this.sla = {
      firstResponseDue: new Date(base.getTime() + hours.firstResponse * 3600_000),
      resolutionDue: new Date(base.getTime() + hours.resolution * 3600_000),
    };
  }
  if (this.isModified('status')) {
    if (this.status === TICKET_STATUS.RESOLVED && !this.resolvedAt) this.resolvedAt = new Date();
    if (this.status === TICKET_STATUS.CLOSED && !this.closedAt) this.closedAt = new Date();
    // Reopening clears resolution timestamps so metrics stay honest.
    if (ACTIVE_STATUSES.includes(this.status)) {
      this.resolvedAt = undefined;
      this.closedAt = undefined;
    }
  }
});

export const Ticket = mongoose.model('Ticket', ticketSchema);
