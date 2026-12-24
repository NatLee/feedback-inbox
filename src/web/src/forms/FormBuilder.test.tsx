import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { fakeApi } from '../test/fakeApi';
import { renderApp } from '../test/render';
import { admin, accounts, meta, site } from '../test/fixtures';

const schema = {schema_version:1,title:'官方網站',description:'留下訊息',submit_label:'送出',success_message:'收到',fields:[{id:'00000000000000000000000000000001',key:'message',label:'訊息',type:'textarea',required:true,help_text:'',sensitivity:'public',validation:{max_length:10000},options:[],default_value:null}]};
const version={id:1,site_id:7,version:1,schema,schema_hash:'hash',published_at:'2026-11-28T00:00:00Z',retired_at:null};
test('adds a required member field and publishes the exact edited schema',async()=>{
 let state={published:version,draft:{revision:1,schema},versions:[version]};
 const calls=fakeApi({'GET /meta':()=>meta,'GET /auth/state':()=>({user:admin,setup_required:false}),'GET /sites/7':()=>site,'GET /users':()=>accounts,'GET /sites/7/form':()=>state,
 'PUT /sites/7/form/draft':body=>{const b=body as {schema:typeof schema};state={...state,draft:{revision:2,schema:b.schema}};return state.draft;},
 'POST /sites/7/form/publish':()=>{state={...state,published:{...version,version:2,schema:state.draft.schema}};return state.published;}});
 renderApp('/sites/7');
 await userEvent.click(await screen.findByRole('button',{name:'新增會員編號'}));
 const row=screen.getByRole('group',{name:'欄位 member_id'});
 await userEvent.click(within(row).getByLabelText('必填'));
 await userEvent.click(screen.getByRole('button',{name:'發布表單'}));
 expect(await screen.findByText('已發布 · v2')).toBeInTheDocument();
 const saved=calls.find(c=>c.method==='PUT')?.body as {schema:{fields:{key:string;required:boolean}[]}};
 expect(saved.schema.fields.find(f=>f.key==='member_id')?.required).toBe(true);
 expect(calls.find(c=>c.path.endsWith('/publish'))?.body).toMatchObject({expected_revision:2});
});

type Schema = typeof schema;
/** 記得住草稿和版本的假後端，行為和伺服器一樣：存草稿、發布都會讓版次加一。 */
function backend(initial: Schema = schema, history = [version]) {
  let state = { published: history[0], draft: { revision: 1, schema: initial }, versions: history };
  const calls = fakeApi({
    'GET /meta': () => meta, 'GET /auth/state': () => ({ user: admin, setup_required: false }), 'GET /sites/7': () => site, 'GET /users': () => accounts,
    'GET /sites/7/form': () => state,
    'PUT /sites/7/form/draft': body => { state = { ...state, draft: { revision: state.draft.revision + 1, schema: (body as { schema: Schema }).schema } }; return state.draft; },
    'POST /sites/7/form/publish': () => { const next = { ...version, id: state.versions.length + 1, version: state.versions.length + 1, schema: state.draft.schema }; state = { published: next, versions: [next, ...state.versions], draft: { ...state.draft, revision: state.draft.revision + 1 } }; return next; },
    'POST /sites/7/form/versions/1/retire': () => ({ ok: true }),
  });
  return { calls, saved: () => calls.filter(c => c.method === 'PUT').map(c => (c.body as { schema: Schema }).schema) };
}
const phone = { ...schema.fields[0], id: '00000000000000000000000000000002', key: 'phone', label: '電話', type: 'text', required: false, validation: { max_length: 50 } };
const publish = () => screen.getByRole('button', { name: '發布表單' });

test('publishing is only offered when visitors would see something different', async () => {
  const { calls } = backend();
  renderApp('/sites/7');
  expect(await screen.findByText('草稿和訪客看到的一樣')).toBeInTheDocument();
  expect(publish()).toBeDisabled();
  await userEvent.type(screen.getByLabelText('表單標題'), '！');
  expect(screen.getByText('有還沒儲存的修改')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '儲存草稿' }));
  expect(await screen.findByText('草稿存好了，訪客看到的還是上一版')).toBeInTheDocument();
  await userEvent.click(publish());
  expect(await screen.findByText('已發布 · v2')).toBeInTheDocument();
  expect(publish()).toBeDisabled();
  expect(calls.filter(c => c.path.endsWith('/publish'))).toHaveLength(1);
});

test('a removed published field can be put back with its original id', async () => {
  const both = { ...schema, fields: [schema.fields[0], phone] };
  const { saved } = backend(both, [{ ...version, schema: both }]);
  renderApp('/sites/7');
  await userEvent.click(await screen.findByRole('button', { name: '移除 phone' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: '移除欄位「電話」？' })).getByRole('button', { name: '移除欄位' }));
  expect(screen.queryByRole('group', { name: '欄位 phone' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '儲存草稿' }));
  expect(await screen.findByText('草稿存好了，訪客看到的還是上一版')).toBeInTheDocument();
  await userEvent.click(within(screen.getByRole('group', { name: '加回先前的欄位' })).getByRole('button', { name: '電話' }));
  await userEvent.click(screen.getByRole('button', { name: '儲存草稿' }));
  expect(await screen.findByText('草稿和訪客看到的一樣')).toBeInTheDocument();
  expect(saved().map(s => s.fields.map(f => f.id))).toEqual([[schema.fields[0].id], [schema.fields[0].id, phone.id]]);
});

test('select options are typed in rows and saved exactly as typed', async () => {
  const { saved } = backend();
  renderApp('/sites/7');
  await userEvent.click(await screen.findByRole('button', { name: '新增欄位' }));
  const row = screen.getByRole('group', { name: '欄位 field_1' });
  // 新欄位打開後可以直接改標籤
  expect(within(row).getByLabelText('顯示標籤')).toHaveFocus();
  await userEvent.selectOptions(within(row).getByLabelText('欄位類型'), 'select');
  const label = within(row).getByLabelText('第 1 個選項的顯示名稱');
  await userEvent.clear(label);
  await userEvent.type(label, 'Pro plan | yearly');
  await userEvent.click(within(row).getByRole('button', { name: '新增選項' }));
  // 還沒填顯示名稱：指出是哪一個，而且不送出
  await userEvent.click(screen.getByRole('button', { name: '儲存草稿' }));
  expect(within(row).getByText('第 2 個選項沒有顯示名稱。')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('還有 1 個地方要改');
  expect(saved()).toHaveLength(0);
  await userEvent.type(within(row).getByLabelText('第 2 個選項的顯示名稱'), 'Free');
  await userEvent.click(screen.getByRole('button', { name: '儲存草稿' }));
  await screen.findByText('草稿存好了，訪客看到的還是上一版');
  expect(saved()[0].fields[1].options).toEqual([{ value: 'option_1', label: 'Pro plan | yearly' }, { value: 'option_2', label: 'Free' }]);
});

test('retiring a version names both consequences and waits for confirmation', async () => {
  const { calls } = backend(schema, [{ ...version, id: 2, version: 2 }, version]);
  renderApp('/sites/7');
  await userEvent.click(await screen.findByRole('button', { name: '停用版本 1' }));
  const dialog = screen.getByRole('dialog', { name: '停用版本 1？' });
  expect(dialog).toHaveTextContent('送出時會收到錯誤');
  expect(dialog).toHaveTextContent('不能再執行 AI 分析');
  expect(calls.some(c => c.path.endsWith('/retire'))).toBe(false);
  await userEvent.click(within(dialog).getByRole('button', { name: '停用版本 1' }));
  expect(await screen.findByText('版本 1 已停用')).toBeInTheDocument();
  expect(calls.filter(c => c.path.endsWith('/retire'))).toHaveLength(1);
});

test('fields can be added where crypto.randomUUID does not exist (plain HTTP on a LAN address)', async () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
  backend();
  renderApp('/sites/7');
  await userEvent.click(await screen.findByRole('button', { name: '新增欄位' }));
  expect(screen.getByRole('group', { name: '欄位 field_1' })).toBeInTheDocument();
});
