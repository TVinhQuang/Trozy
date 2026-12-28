export const contactFields:string[];
export const privacyFields:Record<string,string>;
export const privacyStatuses:Record<string,string>;
export const copyFields:Record<string,string>;
export function requestFields(row:Record<string,any>):Record<string,string>;
export function requestStatus(row:Record<string,any>):string;
