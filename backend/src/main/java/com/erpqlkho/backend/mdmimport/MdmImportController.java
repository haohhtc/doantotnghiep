package com.erpqlkho.backend.mdmimport;

import com.erpqlkho.backend.common.response.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/mdm-import")
@RequiredArgsConstructor
public class MdmImportController {

    private final MdmImportService service;

    @GetMapping("/types")
    public ApiResponse<List<Map<String, Object>>> types() {
        return ApiResponse.ok(service.list().stream().map(i -> Map.<String, Object>of(
                "key", i.key(),
                "label", i.label(),
                "description", i.description(),
                "order", i.order(),
                "columns", i.columns(),
                "sheets", i.sheets())).toList());
    }

    @GetMapping("/history")
    public ApiResponse<List<ImportBatch>> history() {
        return ApiResponse.ok(service.history());
    }

    @GetMapping("/{key}/template")
    public ResponseEntity<byte[]> template(@PathVariable String key) {
        byte[] data = service.template(key);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("mau-nhap-" + key + ".xlsx", StandardCharsets.UTF_8).build().toString())
                .contentType(MediaType.parseMediaType(
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(data);
    }

    @PostMapping("/{key}/validate")
    public ApiResponse<ImportResult> validate(@PathVariable String key, @RequestParam("file") MultipartFile file) {
        return ApiResponse.ok(service.validate(key, file));
    }

    @PostMapping("/{key}/commit")
    public ApiResponse<ImportResult> commit(@PathVariable String key, @RequestParam("file") MultipartFile file) {
        return ApiResponse.ok(service.commit(key, file));
    }
}
