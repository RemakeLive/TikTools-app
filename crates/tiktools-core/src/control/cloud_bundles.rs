//! Cloud assets and packages for the host API. Packages are described
//! here and applied by the host; the Cloud never applies them.

use super::OperationError;
use crate::{
    cloud_bundles::{
        self, AssetIdParams, AssetSetLabelParams, AssetUploadParams, CatalogForkParams,
        CatalogForkResult, CloudAsset, CloudAssetPage, CloudDeleted, CloudPageQuery,
        LibraryItemPage, LibraryItemsQuery, PackageCreateParams, PackageCreated, PackageIdParams,
        PackagePreflight, PackageRecord,
    },
    AppCore,
};

impl AppCore {
    pub async fn bundles_asset_upload(
        &self,
        params: AssetUploadParams,
    ) -> Result<CloudAsset, OperationError> {
        cloud_bundles::upload_asset(self.cloud.auth(), params).await
    }
    pub async fn bundles_package_create(
        &self,
        params: PackageCreateParams,
    ) -> Result<PackageCreated, OperationError> {
        cloud_bundles::create_package(self.cloud.auth(), params).await
    }
    pub async fn bundles_package_read(
        &self,
        params: PackageIdParams,
    ) -> Result<PackageRecord, OperationError> {
        cloud_bundles::read_package(self.cloud.auth(), params).await
    }
    pub async fn bundles_package_preflight(
        &self,
        params: PackageIdParams,
    ) -> Result<PackagePreflight, OperationError> {
        cloud_bundles::preflight_package(self.cloud.auth(), params).await
    }
    pub async fn bundles_library_list(
        &self,
        query: LibraryItemsQuery,
    ) -> Result<LibraryItemPage, OperationError> {
        cloud_bundles::list_library_items(self.cloud.auth(), query).await
    }
    pub async fn bundles_assets_list(
        &self,
        query: CloudPageQuery,
    ) -> Result<CloudAssetPage, OperationError> {
        cloud_bundles::list_assets(self.cloud.auth(), query).await
    }
    pub async fn bundles_asset_set_label(
        &self,
        params: AssetSetLabelParams,
    ) -> Result<CloudAsset, OperationError> {
        cloud_bundles::set_asset_label(self.cloud.auth(), params).await
    }
    pub async fn bundles_asset_delete(
        &self,
        params: AssetIdParams,
    ) -> Result<CloudDeleted, OperationError> {
        cloud_bundles::delete_asset(self.cloud.auth(), params).await
    }
    pub async fn bundles_package_delete(
        &self,
        params: PackageIdParams,
    ) -> Result<CloudDeleted, OperationError> {
        cloud_bundles::delete_package(self.cloud.auth(), params).await
    }
    pub async fn catalog_fork(
        &self,
        params: CatalogForkParams,
    ) -> Result<CatalogForkResult, OperationError> {
        cloud_bundles::fork_catalog_document(self.cloud.auth(), params).await
    }
}
