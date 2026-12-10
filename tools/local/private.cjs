// Windows current-user protection; never prints plaintext credentials.
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {environment}=require('../ci/checks.cjs');
const quote=value=>"'"+String(value).replace(/'/g,"''")+"'";
function powershell(code,input){
 if(process.platform!=='win32')throw Error('Use the Windows local launcher for protected credentials');
 const result=cp.spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',code],{input,encoding:'utf8',env:environment('unit'),windowsHide:true,maxBuffer:2*1024*1024,timeout:20000});
 if(result.status!==0)throw Error('Private local operation failed; no private values logged');
 return result.stdout.trim();
}
function secureDirectory(directory){
 if(!path.isAbsolute(directory)||path.parse(directory).root===directory||/OneDrive/i.test(directory))throw Error('Unsafe private directory');
 fs.mkdirSync(directory,{recursive:true});
 const sid=powershell('[Security.Principal.WindowsIdentity]::GetCurrent().User.Value');
 const result=cp.spawnSync('icacls.exe',[directory,'/grant:r','*'+sid+':(OI)(CI)F','*S-1-5-18:(OI)(CI)F','/inheritance:r'],{encoding:'utf8',env:environment('unit'),windowsHide:true,timeout:20000});
 if(result.status!==0)throw Error('Private directory permissions failed');
}
function write(file,value){
 secureDirectory(path.dirname(file));
 const protectedValue=powershell("$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; [Console]::InputEncoding=[Text.Encoding]::UTF8; $value=[Console]::In.ReadToEnd(); $data=[Text.Encoding]::UTF8.GetBytes($value); $sealed=[Security.Cryptography.ProtectedData]::Protect($data,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($sealed))",JSON.stringify(value));
 const temporary=file+'.tmp-'+process.pid;
 fs.writeFileSync(temporary,JSON.stringify({version:'verity-private-dpapi/v1',protected:protectedValue})+'\n',{flag:'wx',mode:0o600});
 fs.renameSync(temporary,file);
}
function read(file){
 const value=JSON.parse(fs.readFileSync(file,'utf8'));
 if(value.version!=='verity-private-dpapi/v1'||typeof value.protected!=='string'||value.protected.length>1_000_000)throw Error('Unexpected protected local configuration');
 const plaintext=powershell("$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $sealed=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $data=[Security.Cryptography.ProtectedData]::Unprotect($sealed,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::OutputEncoding=[Text.Encoding]::UTF8; [Console]::Out.Write([Text.Encoding]::UTF8.GetString($data))",value.protected);
 return JSON.parse(plaintext);
}
module.exports={secureDirectory,read,write};
