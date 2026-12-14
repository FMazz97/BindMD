-- export.lua: Pandoc filter for the PDF export and the live preview (run by BindMD, one file at a time)

local fpath = ''      -- Markdown file being processed (e.g. chapters/01-x.md), passed with -M filepath=
local exported = {}   -- set of files included in the PDF (environment variable EXPORT_FILES)
local root = os.getenv('EXPORT_ROOT') or ''
-- Zones excluded from the PDF: names of the markers (HTML comments) passed by BindMD.
-- The two names must differ and neither may contain the other.
local excl_start = os.getenv('EXPORT_EXCLUDE_START') or ''
local excl_stop = os.getenv('EXPORT_EXCLUDE_STOP') or ''
-- Document language: default titles of the alerts
local lang = (os.getenv('EXPORT_LANG') or 'en'):lower():match('^(%a+)') or 'en'
-- Live preview (EXPORT_PREVIEW=1): links to other files stay clickable (data-file / data-frag, opened by the
-- app in a tab) and local images load from EXPORT_IMAGE_BASE instead of file://<root>
local preview = os.getenv('EXPORT_PREVIEW') == '1'
local image_base = os.getenv('EXPORT_IMAGE_BASE')

-- Normalizes a relative path: drops "." and resolves ".."
local function norm(p)
  local parts = {}
  for seg in p:gmatch('[^/]+') do
    if seg == '..' then table.remove(parts)
    elseif seg ~= '.' then table.insert(parts, seg) end
  end
  return table.concat(parts, '/')
end

-- Must match fileId() in packages/core/src/pandoc/pandoc.ts
local function id_of(p)
  local s = p:gsub('%.md$', '')
  s = s:gsub('[/ ]', '-')
  return s:lower()
end

local function dir_of(p) return p:match('^(.*)/[^/]*$') or '' end

local function is_external(t)
  return t:match('^%a[%w+.-]*:') ~= nil or t:match('^//') ~= nil
end

-- %XX sequences back to their characters: an address may write a space as %20 (the Image button does, Markdown needs
-- it without <...>), or as a real space (<my image.png>, src="my image.png"); both name the same file
local function url_decode(s)
  return (s:gsub('%%(%x%x)', function(h) return string.char(tonumber(h, 16)) end))
end

-- Local images: absolute file:// path (only used by the browser to load them; not visible in the PDF)
local function resolve_src(src)
  if is_external(src) then return src end
  src = url_decode(src)
  local p = (src:sub(1, 1) == '/') and norm(src) or norm(dir_of(fpath) .. '/' .. src)
  -- characters with a meaning in URLs are percent-encoded; root is already encoded by BindMD
  p = p:gsub('[%%%s#?]', function(c) return string.format('%%%02X', c:byte()) end)
  return (image_base or ('file://' .. root)) .. '/' .. p
end

local function unescape(s)
  s = s:gsub('&quot;', '"'):gsub('&lt;', '<'):gsub('&gt;', '>'):gsub('&amp;', '&')
  return s
end

local alert_titles = {
  en = { NOTE = 'Note', TIP = 'Tip', IMPORTANT = 'Important', WARNING = 'Warning', CAUTION = 'Caution' },
  it = { NOTE = 'Nota', TIP = 'Suggerimento', IMPORTANT = 'Importante', WARNING = 'Avvertenza', CAUTION = 'Attenzione' },
}
local titles = alert_titles[lang] or alert_titles.en
local alerts = {
  NOTE = {'note', titles.NOTE}, TIP = {'tip', titles.TIP}, IMPORTANT = {'important', titles.IMPORTANT},
  WARNING = {'warning', titles.WARNING}, CAUTION = {'caution', titles.CAUTION},
}

-- Code block languages Pandoc does not know, mapped to one it highlights. The original name stays as a
-- second class, so code-colors.js still sees it.
local lang_alias = {
  arduino = 'cpp', ino = 'cpp', jsonc = 'json', json5 = 'json', shell = 'bash', console = 'bash',
  shellsession = 'bash', tsx = 'typescript', mts = 'typescript', cts = 'typescript', mjs = 'javascript',
  cjs = 'javascript', yml = 'yaml', ps = 'powershell', pwsh = 'powershell', ps1 = 'powershell',
  bat = 'dosbat', cmd = 'dosbat', batch = 'dosbat', dockerfile = 'dockerfile', docker = 'dockerfile',
  vb = 'monobasic', ['c#'] = 'cs', csharp = 'cs', ['f#'] = 'fsharp', kt = 'kotlin', rs = 'rust', py = 'python',
  rb = 'ruby', golang = 'go', hcl = 'terraform', tf = 'terraform', conf = 'ini', cfg = 'ini', toml = 'toml',
}

-- Task boxes Pandoc leaves as text: "[-]" (partially done, BindMD extension, not GitHub Markdown) in any list, and every
-- box of a numbered list ("1. [ ]", "1. [x]": GitHub shows them, Pandoc reads tasks only in bullet lists). They become
-- the box characters Pandoc writes as checkboxes; a "[-]" box is followed by a marker span, and the page script shows
-- it as indeterminate (a dash).
local function list_tasks(list)
  local ordered = list.t == 'OrderedList'
  for _, item in ipairs(list.content) do
    local b = item[1]
    local c = b and (b.t == 'Plain' or b.t == 'Para') and b.content
    local s = c and c[1] and c[1].t == 'Str' and c[1].text
    if s and c[2] and c[2].t == 'Space' then
      if s == '[-]' then
        c[1] = pandoc.Str('\u{2610}')
        c:insert(3, pandoc.RawInline('html', '<span class="task-partial"></span>'))
      elseif ordered and (s == '[x]' or s == '[X]') then
        c[1] = pandoc.Str('\u{2612}')
      elseif ordered and s == '[' and c[3] and c[3].t == 'Str' and c[3].text == ']' and c[4] and c[4].t == 'Space' then
        -- "[ ]" is read as "[", space, "]"
        c:remove(1); c:remove(1)
        c[1] = pandoc.Str('\u{2610}')
      end
    end
  end
  return list
end

local function is_task_list(b)
  if b.t ~= 'BulletList' and b.t ~= 'OrderedList' then return false end
  local first = b.content[1] and b.content[1][1]
  local s = first and (first.t == 'Plain' or first.t == 'Para') and first.content[1]
  return s and s.t == 'Str' and (s.text == '\u{2610}' or s.text == '\u{2612}')
end

-- Pandoc closes a task list where an item is not a task ("[-]"): adjacent task lists of the same kind become one again
local function join_task_lists(blocks)
  local out, changed = pandoc.List(), false
  for _, b in ipairs(blocks) do
    local prev = out[#out]
    if prev and prev.t == b.t and is_task_list(prev) and is_task_list(b) then
      prev.content:extend(b.content)
      changed = true
    else
      out:insert(b)
    end
  end
  if changed then return out end
  return nil
end

return {
  -- 0) Task boxes Pandoc leaves as text, then the task lists split by Pandoc joined again
  { BulletList = list_tasks, OrderedList = list_tasks },
  { Blocks = join_task_lists },

  -- 1) Metadata reading (must happen before everything else)
  {
    Meta = function(meta)
      fpath = meta.filepath and pandoc.utils.stringify(meta.filepath) or ''
      for line in (os.getenv('EXPORT_FILES') or ''):gmatch('[^\r\n]+') do
        exported[norm(line)] = true
      end
    end,
  },

  -- 1b) Excluded zones: everything between <!--START_...--> and <!--STOP_...--> (also inside lists or quotes)
  {
    Blocks = function(blocks)
      if excl_start == '' or excl_stop == '' then return nil end
      local function marker(b)
        if b.t == 'RawBlock' and b.format == 'html' then
          if b.text:find(excl_stop, 1, true) then return 'stop' end
          if b.text:find(excl_start, 1, true) then return 'start' end
        end
        return nil
      end
      local out, skipping, changed = pandoc.List(), false, false
      for _, b in ipairs(blocks) do
        local m = marker(b)
        if m == 'start' then skipping, changed = true, true
        elseif m == 'stop' then skipping, changed = false, true
        elseif skipping then changed = true
        else out:insert(b) end
      end
      if skipping then
        io.stderr:write('[export.lua] WARNING: ' .. excl_start .. ' without ' .. excl_stop .. ' in ' .. fpath ..
          ': excluded up to the end of the block\n')
      end
      if changed then return out end
      return nil
    end,
  },

  -- 2) Transformations
  {
    -- Relative links: become internal PDF navigation; links to files not included (LICENSE, assets/, ...) become plain text
    Link = function(l)
      local t = l.target
      if is_external(t) or t:sub(1, 1) == '#' then return nil end  -- web/mailto links and same-file anchors: unchanged
      local path, frag = t:match('^([^#]*)#?(.*)$')
      path = url_decode(path)
      frag = url_decode(frag)
      local target = (path:sub(1, 1) == '/') and norm(path) or norm(dir_of(fpath) .. '/' .. path)
      if preview then
        l.target = '#'
        l.attributes['data-file'] = target
        if frag ~= '' then l.attributes['data-frag'] = frag end
        return l
      end
      if exported[target] then
        local href = '#' .. id_of(target) .. (frag ~= '' and ('--' .. frag) or '')
        local out = pandoc.List({ pandoc.RawInline('html', '<a href="' .. href .. '">') })
        out:extend(l.content)
        out:insert(pandoc.RawInline('html', '</a>'))
        return out
      end
      return l.content
    end,

    CodeBlock = function(cb)
      local first = cb.classes[1]
      local target = first and lang_alias[first:lower()]
      if target and target ~= first then
        cb.classes:insert(1, target)
        return cb
      end
      return nil
    end,

    Image = function(img)
      img.src = resolve_src(img.src)
      return img
    end,

    -- <p align="center"><img src alt width height></p> (raw HTML, also what the Image button writes) -> image with
    -- its size (300 = pixels, 50% = of the text width) in a block aligned left / center / right (left without align,
    -- as on GitHub); HTML comments removed
    RawBlock = function(b)
      if b.format ~= 'html' then return nil end
      local t = b.text
      if t:match('<img') then
        local src = t:match('<img[^>]-src="([^"]*)"')
        if src then
          local alt = unescape(t:match('<img[^>]-alt="([^"]*)"') or '')
          -- plain numbers become pixels: as attributes the stylesheet (height: auto) would win over them
          local function size(name)
            local v = t:match('<img[^>]-' .. name .. '="?(%d+%%?)')
            if not v then return nil end
            return v:match('%%$') and v or (v .. 'px')
          end
          -- as a style: Pandoc writes "300px" back as an attribute, which the stylesheet would override
          local style = {}
          local w, h = size('width'), size('height')
          if w then table.insert(style, 'width:' .. w) end
          if h then table.insert(style, 'height:' .. h) end
          local attrs = #style > 0 and { style = table.concat(style, ';') } or {}
          local align = (t:match('align="?(%a+)') or 'left'):lower()
          if align ~= 'center' and align ~= 'right' then align = 'left' end
          local img = pandoc.Image({ pandoc.Str(alt) }, resolve_src(src), '', pandoc.Attr('', {}, attrs))
          local blocks = { pandoc.Para({ img }) }
          -- caption under the image: <sub>…</sub> (its HTML read as such: <b>, <a>, … keep their meaning)
          local caption = t:match('<sub>(.-)</sub>')
          if caption and caption:match('%S') then
            local doc = pandoc.read(caption, 'html')
            local inl = (doc.blocks[1] and doc.blocks[1].content) or {}
            table.insert(blocks, pandoc.Div({ pandoc.Plain(inl) }, pandoc.Attr('', { 'img-caption' })))
          end
          return pandoc.Div(blocks, pandoc.Attr('', { 'img-block', 'align-' .. align }))
        end
      end
      local stripped = t:gsub('<!%-%-.-%-%->', '')
      if stripped ~= t then
        if stripped:match('^%s*$') then return {} end
        return pandoc.RawBlock('html', stripped)
      end
      return nil
    end,

    -- GitHub alerts (> [!NOTE]) with an optional custom title on the same line as the marker:
    -- converted here into <div class="note"><div class="title">...</div>...</div>
    BlockQuote = function(bq)
      local first = bq.content[1]
      if not first or (first.t ~= 'Para' and first.t ~= 'Plain') then return nil end
      local kind = pandoc.utils.stringify(first):match('^%[!(%u+)%]')
      local def = kind and alerts[kind]
      if not def then return nil end

      -- First line = marker + optional custom title ("> [!NOTE] My title"); the rest is the body
      local inl, i = first.content, 1
      local line = pandoc.List()
      while i <= #inl and inl[i].t ~= 'SoftBreak' and inl[i].t ~= 'LineBreak' do
        line:insert(inl[i])
        i = i + 1
      end
      local rest = pandoc.List()
      for j = i + 1, #inl do rest:insert(inl[j]) end

      local consumed, mlen = 0, #('[!' .. kind .. ']')
      while #line > 0 and consumed < mlen do
        consumed = consumed + #pandoc.utils.stringify(line[1])
        table.remove(line, 1)
      end
      while #line > 0 and line[1].t == 'Space' do table.remove(line, 1) end

      local title_inlines = (#line > 0) and line or pandoc.List({ pandoc.Str(def[2]) })
      local blocks = pandoc.List({
        pandoc.Div({ pandoc.Para(title_inlines) }, pandoc.Attr('', { 'title' })),
      })
      if #rest > 0 then blocks:insert(pandoc.Para(rest)) end
      for k = 2, #bq.content do blocks:insert(bq.content[k]) end
      return pandoc.Div(blocks, pandoc.Attr('', { def[1] }))
    end,
  },
}
