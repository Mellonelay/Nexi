import { wireArray, wireBoolean, wireInteger, wireNullableString, wireObject, wireString } from "../common/response-schema";

const tagSchema = wireObject({ id: wireString, slug: wireString, name: wireString, createdAt: wireString, updatedAt: wireString });

const notificationsItemSchema = wireObject({ id: wireString, userId: wireString, type: wireString, title: wireString, body: wireString, readAt: wireNullableString, metadata: wireNullableString, createdAt: wireString });

const learnCategoriesItemSchema = wireObject({ id: wireString, slug: wireString, name: wireString, description: wireNullableString, sortOrder: wireInteger, status: wireString, createdAt: wireString, updatedAt: wireString });

const categorySchema = { ...wireObject({ id: wireString, slug: wireString, name: wireString, description: wireNullableString, sortOrder: wireInteger, status: wireString, createdAt: wireString, updatedAt: wireString }), nullable: true };

const notificationsSchema = wireArray(notificationsItemSchema);

const tagsItemSchema = wireObject({ articleId: wireString, tagId: wireString, tag: tagSchema });

const learnCategoriesSchema = wireArray(learnCategoriesItemSchema);

const tagsSchema = wireArray(tagsItemSchema);

const mediaItemSchema = wireObject({ id: wireString, articleId: wireNullableString, revisionId: wireNullableString, url: wireString, altText: wireNullableString, provider: wireNullableString, metadata: wireNullableString, createdAt: wireString });

const createLearnCategorySchema = wireObject({ id: wireString, slug: wireString, name: wireString, description: wireNullableString, sortOrder: wireInteger, status: wireString, createdAt: wireString, updatedAt: wireString, auditId: wireString, replayed: wireBoolean, ok: wireBoolean, acceptedKey:wireString }, ["id", "slug", "name", "description", "sortOrder", "status", "createdAt", "updatedAt", "auditId", "replayed", "ok", "acceptedKey"]);

const mediaSchema = wireArray(mediaItemSchema);

const messagesItemSchema = wireObject({ id: wireString, conversationId: wireNullableString, senderId: wireString, recipientId: wireString, body: wireString, deliveryState: wireString, sequence: wireInteger, readAt: wireNullableString, attachments: wireNullableString, createdAt: wireString });

const messagesSchema = wireArray(messagesItemSchema);

const createAnnouncementSchema = wireObject({ id: wireString, title: wireString, body: wireString, targeting: wireNullableString, localizations: wireNullableString, startsAt: wireNullableString, endsAt: wireNullableString, published: wireBoolean, pinned: wireBoolean, pinOrder: wireInteger, createdAt: wireString, updatedAt: wireString, auditId: wireString, replayed: wireBoolean, ok: wireBoolean, acceptedKey:wireString }, ["id", "title", "body", "targeting", "localizations", "startsAt", "endsAt", "published", "pinned", "pinOrder", "createdAt", "updatedAt", "auditId", "replayed", "ok", "acceptedKey"]);

const revisionsItemSchema = wireObject({ id: wireString, articleId: wireString, revision: wireInteger, title: wireString, body: wireString, summary: wireNullableString, localizations: wireNullableString, status: wireString, attachments: wireNullableString, scheduledAt: wireNullableString, publishedAt: wireNullableString, archivedAt: wireNullableString, createdBy: wireNullableString, createdAt: wireString });

const revisionsSchema = wireArray(revisionsItemSchema);

const learnItemSchema = wireObject({ id: wireString, slug: wireString, title: wireString, body: wireString, summary: wireNullableString, localizations: { type: "object", additionalProperties: true }, status: wireString, attachments: wireNullableString, categoryId: wireNullableString, scheduledAt: wireNullableString, publishedAt: wireNullableString, archivedAt: wireNullableString, createdAt: wireString, updatedAt: wireString, category: categorySchema, tags: tagsSchema, media: mediaSchema, revisions: revisionsSchema }, ["localizations"]);

const learnSchema = wireArray(learnItemSchema);

const createLearnSchema = wireObject({ id: wireString, slug: wireString, title: wireString, body: wireString, summary: wireNullableString, localizations: wireNullableString, status: wireString, attachments: wireNullableString, categoryId: wireNullableString, scheduledAt: wireNullableString, publishedAt: wireNullableString, archivedAt: wireNullableString, createdAt: wireString, updatedAt: wireString, category: categorySchema, tags: tagsSchema, media: mediaSchema, revisions: revisionsSchema, auditId: wireString, replayed: wireBoolean, ok: wireBoolean, acceptedKey:wireString }, ["id", "slug", "title", "body", "summary", "localizations", "status", "attachments", "categoryId", "scheduledAt", "publishedAt", "archivedAt", "createdAt", "updatedAt", "category", "tags", "media", "auditId", "replayed", "ok", "acceptedKey"]);

export const communicationsResponseSchemas = {
  messages: messagesSchema,
  conversations: wireArray(wireObject({ id: wireString, counterpartId: wireString, state: wireString, readState: wireString, deliveryState: wireString, updatedAt: wireString, messages: messagesSchema })),
  notifications: notificationsSchema,
  adminNotifications: notificationsSchema,
  read: notificationsItemSchema,
  announcements: wireArray(wireObject({ id: wireString, title: wireString, body: wireString, targeting: wireNullableString, localizations: { type: "object", additionalProperties: true }, startsAt: wireNullableString, endsAt: wireNullableString, published: wireBoolean, pinned: wireBoolean, pinOrder: wireInteger, createdAt: wireString, updatedAt: wireString }, ["localizations"])),
  learn: learnSchema,
  learnCategories: learnCategoriesSchema,
  adminLearnCategories: wireArray(wireObject({id:wireString,slug:wireString,name:wireString,description:wireNullableString,sortOrder:wireInteger,status:wireString,createdAt:wireString,updatedAt:wireString,reviewedConfiguration:wireString})),
  learnDetail: learnItemSchema,
  createAnnouncement: createAnnouncementSchema,
  updateAnnouncement: createAnnouncementSchema,
  publishAnnouncement: createAnnouncementSchema,
  sendAdminNotification: wireObject({ id: wireString, userId: wireString, type: wireString, title: wireString, body: wireString, readAt: wireNullableString, metadata: wireNullableString, createdAt: wireString, auditId: wireString, replayed: wireBoolean, ok: wireBoolean }, ["id", "userId", "type", "title", "body", "readAt", "metadata", "createdAt", "auditId", "ok", "replayed"]),
  adminLearnArticles: learnSchema,
  createLearnCategory: createLearnCategorySchema,
  updateLearnCategoryStatus: createLearnCategorySchema,
  createLearn: createLearnSchema,
  updateLearn: createLearnSchema,
  publishLearn: createLearnSchema,
};
