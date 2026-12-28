export declare function reminderMailId(notice: Record<string, any>, userId: string): string;
export declare const queueReminderSql: string;
export declare const noticeCategories: string[];
export declare const preferenceKeys: string[];
export declare function noticeCategory(notice: Record<string, any>): string;
export declare function acceptsNotice(preferences: Record<string, any>, notice: Record<string, any>, channel: string): boolean;
