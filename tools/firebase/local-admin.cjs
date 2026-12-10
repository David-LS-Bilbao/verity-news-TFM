// Assign an existing verified personal account only in the explicitly selected V2 staging project.
'use strict';
const {createRequire}=require('node:module'),path=require('node:path'),{createHash}=require('node:crypto');
const {configured,PROJECT}=require('./local-readiness.cjs'),{updateAdminRole}=require('../../scripts/firebase-admin-role.cjs');
function parse(args){if(!['inspect','grant'].includes(args[0])||args.length!==3||args[1]!=='--email'||!/^\S+@\S+\.\S+$/.test(args[2]))throw Error('Use inspect|grant --email EMAIL');return{operation:args[0],email:args[2].trim().toLowerCase()};}
function eligible(user,email){return user.email?.toLowerCase()===email&&user.emailVerified===true&&user.disabled!==true&&!!user.uid&&!user.uid.startsWith('verity-validation-')&&!user.email.endsWith('.invalid');}
async function operate(auth,input){const account=await auth.getUserByEmail(input.email);if(!eligible(account,input.email))throw Error('Enabled verified personal account required');
 if(input.operation==='grant')await updateAdminRole(auth,'grant',account.uid);
 const current=await auth.getUser(account.uid);if(!eligible(current,input.email)||current.uid!==account.uid||(input.operation==='grant'&&current.customClaims?.admin!==true))throw Error('Account verification failed');
 return{projectId:PROJECT,accountDigest:createHash('sha256').update(current.uid).digest('hex'),verifiedEmail:true,admin:current.customClaims?.admin===true,changed:input.operation==='grant',tokenRefreshRequired:input.operation==='grant'};
}
async function main(args,env=process.env){if(!args.length||args[0]==='plan'){console.log(JSON.stringify({defaultConnects:false,projectId:PROJECT,commands:['inspect --email EMAIL','grant --email EMAIL'],requires:'existing enabled personal account with verified email',createsUser:false}));return;}
 const input=parse(args),config=configured(env),req=createRequire(path.resolve(__dirname,'../../backend/package.json')),{initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getAuth}=req('firebase-admin/auth');
 const app=initializeApp({credential:cert({projectId:config.projectId,clientEmail:config.clientEmail,privateKey:config.privateKey})},'verity-local-personal-admin');try{console.log(JSON.stringify(await operate(getAuth(app),input)));}finally{await deleteApp(app);}}
module.exports={parse,eligible,operate,main};if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Personal administrator operation refused or failed; account details withheld.');process.exitCode=1;});
