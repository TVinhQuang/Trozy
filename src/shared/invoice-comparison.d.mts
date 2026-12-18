type Bill=Record<string,any>;
export function previousPeriod(period:string):string;
export function billedUsage(row:Bill,utility:'electric'|'water'):number|null;
export function compareInvoice(row:Bill,rows:Bill[],period?:string):{previous:Bill;delta:number;lines:{name:string;diff:number;usage:string}[]}|null;
