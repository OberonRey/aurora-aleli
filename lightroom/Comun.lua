-- Encargos: un texto con las fotos que se mandan y otro, al lado, con las que Aurora Aleli ya ha guardado.
local LrApplication = import 'LrApplication'
local LrFileUtils = import 'LrFileUtils'
local LrPathUtils = import 'LrPathUtils'

local M = {}

function M.carpeta()
	local d = LrPathUtils.child(LrPathUtils.getStandardFilePath('temp'), 'Aurora Aleli encargos')
	LrFileUtils.createAllDirectories(d)
	return d
end

-- Copia en la foto nueva lo que Lightroom sabe de la original.
local function heredar(nueva, original)
	for _, k in ipairs { 'title', 'caption', 'copyright', 'creator' } do
		local v = original:getFormattedMetadata(k)
		if v and v ~= '' then nueva:setRawMetadata(k, v) end
	end
	local estrellas, etiqueta = original:getRawMetadata('rating'), original:getFormattedMetadata('label')
	if estrellas and estrellas ~= 0 then nueva:setRawMetadata('rating', estrellas) end
	if etiqueta and etiqueta ~= '' then nueva:setRawMetadata('label', etiqueta) end
	for _, k in ipairs(original:getRawMetadata('keywords') or {}) do nueva:addKeyword(k) end
end

-- Añade al catálogo lo que ya esté guardado. Devuelve cuántas son nuevas y si el encargo ha terminado.
function M.recoger(encargo)
	local hechas = LrPathUtils.replaceExtension(encargo, 'hechas')
	if not LrFileUtils.exists(hechas) then return 0, false end
	local catalogo, nuevas, fin, error = LrApplication.activeCatalog(), 0, false, nil
	for linea in (LrFileUtils.readFile(hechas) or ''):gmatch('[^\r\n]+') do
		local entrada, salida = linea:match('^hecha\t([^\t]+)\t([^\t]+)$')
		if linea == 'fin' then
			fin = true
		elseif salida and LrFileUtils.exists(salida) and not catalogo:findPhotoByPath(salida) then
			local original = catalogo:findPhotoByPath(entrada)
			local estado = catalogo:withWriteAccessDo('Añadir foto de Aurora Aleli', function()
				local nueva
				if original then nueva = catalogo:addPhoto(salida, original, 'above') else nueva = catalogo:addPhoto(salida) end
				if nueva and original then heredar(nueva, original) end
			end, { timeout = 30 })
			if estado == 'executed' then nuevas = nuevas + 1 else error = salida end
		end
	end
	return nuevas, fin and not error
end

function M.borrar(encargo)
	LrFileUtils.delete(encargo)
	LrFileUtils.delete(LrPathUtils.replaceExtension(encargo, 'hechas'))
end

-- Una ruta libre junto a la original. `usadas` evita repetir nombre dentro del mismo envío.
function M.salida(ruta, usadas)
	local base = LrPathUtils.removeExtension(ruta) .. '-Aurora'
	local p, n = base .. '.tif', 1
	while usadas[p:lower()] or LrFileUtils.exists(p) do
		n = n + 1
		p = base .. '-' .. n .. '.tif'
	end
	usadas[p:lower()] = true
	return p
end

return M
