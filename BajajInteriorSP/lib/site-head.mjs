import tags from '../site-head.json' with {type:'json'};

export function publicHeadTags({preview=false}={}){
 return preview?'':tags.analytics;
}

// Permit only the requested inline bootstrap and Google's Analytics endpoints
// on published CMS pages. Administrative pages retain their existing policy.
export function analyticsPolicy(policy){
 return policy
  .replace("script-src 'self'",`script-src 'self' https://www.googletagmanager.com '${tags.inlineHash}'`)
  .replace("connect-src 'self'","connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com")
  .replace("img-src 'self' data: blob:","img-src 'self' data: blob: https://*.google-analytics.com");
}
