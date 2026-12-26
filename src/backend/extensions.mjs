/** B03 uses the photo review workflow. Other providers receive authorized data.
 * Do not grant providers a database handle or authority to mutate money/contracts.
 * Return suggested values only; normal core validation/confirmation remains mandatory.
 */
export const extensionNames=['B01','B02','B03','B04','B05'];
const providers=new Map();
export function registerExtension(name,provider) {
  if(name==='B03'||!extensionNames.includes(name)||typeof provider!=='function')throw new TypeError('Unknown extension or invalid provider');
  providers.set(name,provider);
}
export const extensionCapabilities=(meterEnabled=false)=>Object.fromEntries(extensionNames.map(name=>[name,name==='B03'?meterEnabled:providers.has(name)]));
export async function runExtension(name,{user,data,input,file}) {
  const provider=providers.get(name);
  if(!provider){const error=new Error('Tính năng này chưa được kết nối. Bạn vẫn có thể sử dụng các nghiệp vụ thông thường.');error.status=501;throw error;}
  return provider({user:structuredClone(user),data:structuredClone(data),input:structuredClone(input||{}),...(file?{file:{bytes:Buffer.from(file.bytes),type:file.type}}:{})});
}
