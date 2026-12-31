Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfPageRenderOptions,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object Name -eq AsTask
$generic = $methods | Where-Object { $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await-Operation($operation, $type) {
  $task = $generic.MakeGenericMethod($type).Invoke($null, @($operation))
  $task.Wait()
  $task.Result
}
$actionMethod = $methods | Where-Object { $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
$file = Await-Operation ([Windows.Storage.StorageFile]::GetFileFromPathAsync('D:\personal\Ritesh\Handover Documents\Clean_Laundry_Master_Backend_Handover.pdf')) ([Windows.Storage.StorageFile])
$pdf = Await-Operation ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
foreach ($index in @(0, 4, 10)) {
  $page = $pdf.GetPage($index)
  $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $options = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $options.DestinationWidth = 900
  $task = $actionMethod.Invoke($null, @($page.RenderToStreamAsync($stream, $options)))
  $task.Wait()
  $stream.Seek(0)
  $netStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
  $output = [System.IO.File]::Create("D:\personal\Ritesh\.handover_work\page-$index.jpg")
  $netStream.CopyTo($output)
  $output.Dispose()
  $netStream.Dispose()
  $page.Dispose()
}
Write-Output "Rendered $($pdf.PageCount) pages"
