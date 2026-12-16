import {z} from 'zod';
import {uuidSchema} from './ids.js';
import {r4ReferencesSchema} from './r4-context.js';
import {builtinWorkflowSchema} from './r4-extension.js';
export const r3DraftSchema=z.object({text:z.string().max(16384).refine(value=>!value.includes('\0')),references:r4ReferencesSchema,workflow:builtinWorkflowSchema.optional(),retryOfRequestId:uuidSchema.optional(),permitRequestId:uuidSchema.optional(),attempt:z.object({identity:z.string().max(65536),requestId:uuidSchema}).strict().optional()}).strict();
export const r3DraftViewSchema=z.object({revision:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),draft:r3DraftSchema.nullable()}).strict();
export type R3Draft=z.infer<typeof r3DraftSchema>;
export type R3DraftView=z.infer<typeof r3DraftViewSchema>;
