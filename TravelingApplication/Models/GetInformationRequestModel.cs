using Microsoft.AspNetCore.Mvc;
using System.ComponentModel.DataAnnotations;

namespace TravelingApplication.Models
{
    public class GetInformationRequestModel
    {
        [FromQuery(Name = "Country")]
        public string Country { get; set; }
    }
}