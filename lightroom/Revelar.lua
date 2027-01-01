-- Manda los archivos originales a Aurora Aleli y va añadiendo al catálogo las fotos que vuelven.
local LrApplication = import 'LrApplication'
local LrDialogs = import 'LrDialogs'
local LrFileUtils = import 'LrFileUtils'
local LrFunctionContext = import 'LrFunctionContext'
local LrPathUtils = import 'LrPathUtils'
local LrProgressScope = import 'LrProgressScope'
local LrShell = import 'LrShell'
local LrTasks = import 'LrTasks'
local LrUUID = import 'LrUUID'
local Comun = require 'Comun'
local SIRVEN = { RAW = true, DNG = true, JPG = true, TIFF = true, PNG = true }

LrFunctionContext.postAsyncTaskWithContext('aurora-aleli', function(contexto)
	LrDialogs.attachErrorDialogToFunctionContext(contexto)
	local programa = require 'Ruta'
	if not LrFileUtils.exists(programa) then
		return LrDialogs.message('No encuentro Aurora Aleli', 'Ábrelo y vuelve a conectarlo en Preferencias › Lightroom.', 'warning')
	end
	local lineas, fallan, usadas = {}, 0, {}
	for _, foto in ipairs(LrApplication.activeCatalog():getTargetPhotos()) do
		local ruta = foto:getRawMetadata('path')
		if not SIRVEN[foto:getRawMetadata('fileFormat')] or not LrFileUtils.exists(ruta) then
			fallan = fallan + 1
		else
			lineas[#lineas + 1] = 'foto\t' .. ruta .. '\t' .. Comun.salida(ruta, usadas)
		end
	end
	if #lineas == 0 then
		return LrDialogs.message('No hay fotos que enviar', 'Aurora Aleli abre RAW, DNG, JPG, TIFF y PNG, y su archivo tiene que estar en el disco.', 'info')
	end
	local encargo = LrPathUtils.child(Comun.carpeta(), LrUUID.generateUUID() .. '.aurora-encargo')
	local f = assert(io.open(encargo, 'wb'))
	f:write(table.concat(lineas, '\n'), '\n')
	f:close()
	LrShell.openFilesInApp({ encargo }, programa)
	if fallan > 0 then LrDialogs.showBezel(fallan .. ' sin enviar: otro formato o archivo que falta') end

	local marcha = LrProgressScope { title = 'Esperando fotos de Aurora Aleli', functionContext = contexto }
	marcha:setCancelable(true)
	local hechas, fin = 0, false
	while not fin and not marcha:isCanceled() do
		LrTasks.sleep(1)
		local n
		n, fin = Comun.recoger(encargo)
		if n > 0 then
			hechas = hechas + n
			marcha:setPortionComplete(hechas, #lineas)
			LrDialogs.showBezel(n == 1 and 'Foto de Aurora Aleli añadida' or n .. ' fotos de Aurora Aleli añadidas')
		end
	end
	marcha:done()
	if fin then Comun.borrar(encargo) end
end)
