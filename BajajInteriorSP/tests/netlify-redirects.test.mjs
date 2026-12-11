import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import edgeHandler,{proxyBackend,config} from '../netlify/edge-functions/bajaj-backend.js';
import {canonicalDomainRedirect} from '../lib/netlify-domains.mjs';
import {allowedNetlifyOrigin,acceptNetlifyGateway,BACKEND_ORIGIN} from '../lib/netlify-gateway.mjs';

const target='https://bajajinteriorsp.com.br';
const domains=['bajaj-interiorsp.com.br','bajajriopreto.com.br','interiorspmotos.com.br','bajajinterior.com.br','bajajprudente.com.br','bajajbauru.com.br','bajajaracatuba.com.br'];
const hosts=[...domains.flatMap(host=>[host,`www.${host}`]),'bajaj-interiorsp.netlify.app'];
const paths=['/','/motos/dominar-400/','/admin','/api/contact','/api/auth/login','/blog/artigo/','/ofertas/campanha/','/seminovas/moto/','/conteudos/arquivo','/midia/foto.webp','/pos-venda/revisoes'];
const query='?utm_source=teste&utm_campaign=a%2Fb&termo=a+b&filtro=1&filtro=2&empty=';

test('hosts secundários retornam 301 antes de consultar segredo, origem ou backend',async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;throw Error('Não deve consultar o backend.');};
 for(const host of hosts)for(const scheme of ['http','https'])for(const path of paths){
  const request=new Request(`${scheme}://${host}${path}${query}`);
  const response=await proxyBackend(request,{}, {fetcher});
  assert.equal(response.status,301,request.url);
  assert.equal(response.headers.get('Location'),target+path+query);
  assert.equal(await response.text(),'');
 }
 // The production entry point must redirect without Netlify.env being available.
 assert.equal(edgeHandler(new Request('https://bajajriopreto.com.br/admin/'),{}).status,301);
 assert.equal((await proxyBackend(new Request('https://bajajbauru.com.br/api/contact'+query,{method:'POST',headers:{Origin:'https://bajajbauru.com.br'},body:'{}'}),{}, {fetcher})).status,301);
 assert.equal(calls,0);
});

test('primários, deploy previews e hosts desconhecidos não entram em redirecionamento',()=>{
 for(const host of ['bajajinteriorsp.com.br','www.bajajinteriorsp.com.br','deploy-preview-42--bajaj-interiorsp.netlify.app','6af32df0d687f8b7ec2a9343--bajaj-interiorsp.netlify.app','branch-name--bajaj-interiorsp.netlify.app','bajajriopreto.com.br.evil.test','evil.test']){
  assert.equal(canonicalDomainRedirect(new Request(`https://${host}/ofertas/${query}`)),null,host);
 }
 const response=canonicalDomainRedirect(new Request('https://bajajriopreto.com.br//evil.test/a%2Fb/?q=%26%3D'));
 assert.equal(response.headers.get('Location'),target+'//evil.test/a%2Fb/?q=%26%3D');
});

test('gateway mantém assinatura e acesso às rotas nos dois primários e previews',async()=>{
 const secret='isolated-domain-test-secret-not-production';
 for(const origin of [target,'https://www.bajajinteriorsp.com.br','https://deploy-preview-42--bajaj-interiorsp.netlify.app']){
  assert.equal(allowedNetlifyOrigin(origin),true);
  const request=new Request(origin+'/admin/'+query);
  const response=await proxyBackend(request,{ip:'203.0.113.9'},{secret,fetcher:async upstream=>{
   const restored=await acceptNetlifyGateway(upstream,secret);
   assert.ok(restored instanceof Request);assert.equal(restored.url,request.url);
   assert.ok(upstream.url.startsWith(BACKEND_ORIGIN));return new Response('ok');
  }});
  assert.equal(response.status,200);assert.equal(await response.text(),'ok');
 }
 for(const origin of ['https://bajajinteriorsp.com.br.evil.test','https://bajajriopreto.com.br','http://bajajinteriorsp.com.br'])assert.equal(allowedNetlifyOrigin(origin),false);
});

test('TOML preserva build, funções e rotas; cobre HTTP e HTTPS sem regras genéricas',()=>{
 const toml=JSON.parse(execFileSync('python3',['-c','import json,tomllib,sys; print(json.dumps(tomllib.loads(sys.stdin.read())))'],{input:readFileSync(new URL('../netlify.toml',import.meta.url),'utf8'),encoding:'utf8'}));
 assert.equal(toml.build.command,'python3 build.py');assert.equal(toml.build.publish,'public');
 assert.equal(toml.build.edge_functions,'netlify/edge-functions');
 assert.equal(toml.functions.directory,'netlify/functions');assert.equal(toml.functions.node_bundler,'esbuild');
 for(const path of config.path)assert.ok(toml.edge_functions.some(route=>route.function==='bajaj-backend'&&route.path===path),path);
 assert.equal(toml.redirects.length,hosts.length*2);
 for(const host of hosts)for(const scheme of ['http','https']){
  const rules=toml.redirects.filter(rule=>rule.from===`${scheme}://${host}/*`);
  assert.equal(rules.length,1);assert.equal(rules[0].to,target+'/:splat');
  assert.equal(rules[0].status,301);assert.equal(rules[0].force,true);
  assert.equal(rules[0].query,undefined,'Netlify deve repassar os parâmetros sem substituição.');
 }
});
