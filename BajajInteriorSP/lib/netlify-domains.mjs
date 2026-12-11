export const PRIMARY_ORIGIN='https://bajajinteriorsp.com.br';
export const PRIMARY_HOSTS=new Set(['bajajinteriorsp.com.br','www.bajajinteriorsp.com.br']);
const secondaryDomains=[
 'bajaj-interiorsp.com.br',
 'bajajriopreto.com.br',
 'interiorspmotos.com.br',
 'bajajinterior.com.br',
 'bajajprudente.com.br',
 'bajajbauru.com.br',
 'bajajaracatuba.com.br',
];
export const SECONDARY_HOSTS=new Set([
 ...secondaryDomains.flatMap(host=>[host,`www.${host}`]),
 'bajaj-interiorsp.netlify.app',
]);

// Match exact secondary hosts only. Primary hosts and deploy previews pass through.
export function canonicalDomainRedirect(request){
 const url=new URL(request.url);
 if(!SECONDARY_HOSTS.has(url.hostname))return null;
 return new Response(null,{status:301,headers:{Location:PRIMARY_ORIGIN+url.pathname+url.search}});
}
