// Run with the repository's unchanged PhoneToolCatalog.kt and Json.kt.
import com.deepseekharness.huangfeiyun.phone.PhoneToolCatalog
import com.deepseekharness.huangfeiyun.phone.Json
fun main() { print(Json.write(PhoneToolCatalog.listJson())) }
