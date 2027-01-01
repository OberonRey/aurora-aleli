-- Añade lo que se guardó en Aurora Aleli mientras Lightroom estaba cerrado o la espera cancelada.
local LrDialogs = import 'LrDialogs'
local LrFileUtils = import 'LrFileUtils'
local LrFunctionContext = import 'LrFunctionContext'
local LrPathUtils = import 'LrPathUtils'
local Comun = require 'Comun'

LrFunctionContext.postAsyncTaskWithContext('aurora-aleli-traer', function(contexto)
	LrDialogs.attachErrorDialogToFunctionContext(contexto)
	local total = 0
	for p in LrFileUtils.files(Comun.carpeta()) do
		if LrPathUtils.extension(p) == 'aurora-encargo' then
			local n, fin = Comun.recoger(p)
			total = total + n
			if fin then Comun.borrar(p) end
		end
	end
	if total == 0 then
		LrDialogs.message('No hay fotos nuevas', 'Todo lo que guardaste en Aurora Aleli ya está en el catálogo.', 'info')
	else
		LrDialogs.showBezel(total == 1 and '1 foto añadida' or total .. ' fotos añadidas')
	end
end)
