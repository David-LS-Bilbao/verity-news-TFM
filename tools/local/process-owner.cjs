// Inspect only one PID; a reused PID must never count as the local app manager.
'use strict';
const path=require('node:path'),cp=require('node:child_process'),{promisify}=require('node:util');
const {safeEnvironment}=require('./backup.cjs');
const execFile=promisify(cp.execFile),windows=path.win32;
const SCRIPT=windows.resolve(__dirname,'local.cjs').toLowerCase();
const slash=String.fromCharCode(92),quote=String.fromCharCode(34);

// Windows command-line quoting, including backslashes immediately before a quote.
function argumentsOf(command){
 if(typeof command!=='string'||command.length>65536||Array.from(command).some(c=>c.charCodeAt(0)<32&&c!==String.fromCharCode(9)))return null;
 const result=[];let word='',started=false,quoted=false;
 for(let i=0;i<command.length;){
  const char=command[i];
  if(!quoted&&(char===' '||char===String.fromCharCode(9))){if(started){result.push(word);word='';started=false;}i++;continue;}
  if(char===slash){
   let end=i;while(command[end]===slash)end++;
   const count=end-i;
   if(command[end]===quote){word+=slash.repeat(Math.floor(count/2));if(count%2)word+=quote;else quoted=!quoted;i=end+1;}
   else{word+=slash.repeat(count);i=end;}
   started=true;continue;
  }
  if(char===quote){quoted=!quoted;started=true;i++;continue;}
  word+=char;started=true;i++;
 }
 if(quoted)return null;
 if(started)result.push(word);
 return result;
}
function ownScript(value){
 if(typeof value!=='string')return false;
 const normalized=windows.normalize(value).toLowerCase();
 return windows.isAbsolute(normalized)?normalized===SCRIPT:normalized===windows.join('tools','local','local.cjs');
}
function managerCommand(command){
 const args=argumentsOf(command);
 if(!args||args.length<3||!['node','node.exe'].includes(windows.basename(args[0]).toLowerCase()))return false;
 const valueOptions=new Set(['--env-file','--env-file-if-exists','-r','--require','--import','--loader','--experimental-loader','--inspect-port','--conditions','-C','--title','--openssl-config']);
 const blocked=new Set(['--eval','--print','--check','--test','--run','--help','--version']);
 let index=1;
 while(index<args.length&&args[index].startsWith('-')){
  const arg=args[index],option=arg.split('=',1)[0];
  if(arg==='--'){index++;break;}
  if(blocked.has(option)||(arg[1]!=='-'&&['e','p','c'].includes(arg[1])))return false;
  if(valueOptions.has(arg)){if(index+1>=args.length)return false;index+=2;}
  else index++;
 }
 return index+2===args.length&&ownScript(args[index])&&args[index+1]==='start';
}
async function executeDefault(executable,args,options){
 return(await execFile(executable,args,{env:options.env,encoding:'utf8',windowsHide:true,timeout:options.timeout,maxBuffer:65536})).stdout;
}
async function isManager(pid,{execute=executeDefault}={}){
 if(!Number.isSafeInteger(pid)||pid<=0||pid>0xffffffff)return false;
 // PID is the only interpolation and has already been validated as a Windows DWORD.
 const code="$ErrorActionPreference='Stop'; $p=Get-CimInstance -ClassName Win32_Process -Filter 'ProcessId="+pid+"' -Property Name,CommandLine -ErrorAction Stop; if($null -eq $p){[Console]::Out.Write('null')}else{[pscustomobject]@{name=$p.Name;commandLine=$p.CommandLine}|ConvertTo-Json -Compress}";
 try{
  const raw=await execute('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(code,'utf16le').toString('base64')],{env:safeEnvironment(),capture:true,windowsHide:true,timeout:10000});
  const info=typeof raw==='string'?JSON.parse(raw):raw;
  return !!info&&!Array.isArray(info)&&typeof info==='object'&&typeof info.name==='string'&&info.name.toLowerCase()==='node.exe'&&managerCommand(info.commandLine);
 }catch{return false;}
}
module.exports={isManager};
