import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
const data=JSON.parse(readFileSync('dist/pingo-commercial-knowledge.json','utf8'));
test('published commercial feed corresponds to the exact landing source used by this build',()=>{
  assert.equal(data.schemaVersion,1);assert.equal(data.source,'https://www.pin-ngo.com/');
  assert.equal(data.contentVersion,createHash('sha256').update(readFileSync('src/pages/LandingContent.tsx','utf8')).digest('hex'));
  assert.ok(Number.isFinite(Date.parse(data.builtAt)));
});
test('Spanish and English public content explain the platform and its displayed plans',()=>{
  for(const lang of ['es','en']){
    assert.ok(data.languages[lang].length>2000);assert.ok(data.languages[lang].includes('Pin&Go'));
    assert.ok(data.languages[lang].includes('$39.99'));assert.ok(data.languages[lang].includes('Pin AI'));
  }
});
test('illustrative guest conversations and iframe implementation do not become sales facts',()=>{
  for(const lang of ['es','en']){
    assert.ok(!data.languages[lang].includes('11:00'));assert.ok(!data.languages[lang].includes('srcdoc'));
    assert.ok(!data.languages[lang].includes('<iframe'));assert.ok(!data.languages[lang].includes('maxLength='));
  }
});

test('monthly rate distinguishes lock from property and removes the promotional deadline',()=>{
 const es=data.languages.es, en=data.languages.en;
 assert.match(es,/\$29\.99 al mes por cerradura/);
 assert.match(en,/\$29\.99 per lock per month/);
 assert.match(es,/Con Pin AI: \$39\.99 al mes/);
 assert.match(en,/With Pin AI: \$39\.99 per month/);
 assert.match(es,/\$10 al mes por propiedad activada/);
 assert.match(en,/\$10 per enabled property per month/);
 assert.doesNotMatch(es,/Precio regular|30 de junio de 2027|\$1\.00 por reservación/);
 assert.doesNotMatch(en,/Regular price|June 30, 2027|\$1\.00 per reservation/);
 const home=readFileSync('home.html','utf8');
 assert.match(home,/\$29\.99/); assert.match(home,/\$10 mensuales por propiedad/);
 assert.doesNotMatch(home,/\$49\.99|30 de junio de 2027/);
});

test('HaaS retains hardware package amounts and includes Pin AI separately from SaaS add-on',()=>{
 assert.match(data.languages.es,/Los paquetes HaaS incluyen Pin AI sin costo adicional/);
 assert.match(data.languages.en,/HaaS packages include Pin AI at no additional cost/);
 const haas=readFileSync('src/components/HaasConfigurator.tsx','utf8');assert.match(haas,/Pin AI está incluido/);assert.match(haas,/Pin AI is included/);assert.doesNotMatch(haas,/Pin AI: \$10/);
 const signup=readFileSync('src/pages/auth/SignupPage.tsx','utf8');assert.match(signup,/haas\?t\('Pin AI incluido en tu membresía HaaS/);assert.match(signup,/Optional Pin AI: \$10 per enabled property/);
});
